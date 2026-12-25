import { db } from 'sdk';
import { answerCallback, editRich, keyboard, sendRich } from './replies.js';
import { escapeHtml, rankDecoration, t, parsePage } from './text.js';

const PAGE_SIZE = 20;

function periodFilter(resetAt) {
  return resetAt > 0 ? ' AND voted_at >= :reset' : '';
}

function periodArgs(groupId, resetAt, extras = {}) {
  const values = { ':group': groupId, ...extras };
  if (resetAt > 0) values[':reset'] = resetAt;
  return values;
}

async function currentGroup(message) {
  return db.get('SELECT reset_at FROM groups WHERE id = :id', {
    ':id': String(message.chat.id),
  });
}

async function loadStats(groupId, resetAt, requestedPage) {
  const filter = periodFilter(resetAt);
  const totals = await db.get(
    'SELECT COUNT(DISTINCT clown_id) AS participants, ' +
    'COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END), 0) AS positive, ' +
    'COALESCE(-SUM(CASE WHEN quantity < 0 THEN quantity ELSE 0 END), 0) AS negative, ' +
    'COALESCE(SUM(quantity), 0) AS net ' +
    'FROM clown_votes WHERE group_id = :group' + filter,
    periodArgs(groupId, resetAt),
  );
  const count = await db.get(
    'SELECT COUNT(DISTINCT clown_id) AS total FROM clown_votes ' +
    'WHERE group_id = :group' + filter,
    periodArgs(groupId, resetAt),
  );
  const total = Number(count?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages - 1);
  const rows = await db.all(
    'SELECT v.clown_id, COALESCE(u.name, v.clown_id) AS name, ' +
    'SUM(v.quantity) AS score FROM clown_votes v ' +
    'LEFT JOIN users u ON u.id = v.clown_id ' +
    'WHERE v.group_id = :group' + (resetAt > 0 ? ' AND v.voted_at >= :reset' : '') +
    ' GROUP BY v.clown_id, u.name ORDER BY score DESC, v.clown_id ASC ' +
    'LIMIT :limit OFFSET :offset',
    periodArgs(groupId, resetAt, {
      ':limit': PAGE_SIZE,
      ':offset': page * PAGE_SIZE,
    }),
  );
  return {
    totals: {
      participants: Number(totals?.participants ?? 0),
      positive: Number(totals?.positive ?? 0),
      negative: Number(totals?.negative ?? 0),
      net: Number(totals?.net ?? 0),
    },
    total,
    pages,
    page,
    rows,
  };
}

function statsKeyboard(locale, page, pages) {
  const navigation = [];
  if (page > 0) navigation.push({
    text: t(locale, 'previous'),
    callback_data: 'stats:page:' + (page - 1),
  });
  if (page + 1 < pages) navigation.push({
    text: t(locale, 'next'),
    callback_data: 'stats:page:' + (page + 1),
  });
  const rows = [];
  if (navigation.length) rows.push(navigation);
  rows.push([{ text: t(locale, 'close'), callback_data: 'panel:close' }]);
  return keyboard(rows);
}

function statsHtml(locale, groupName, stats, resetAt) {
  const totals = stats.totals;
  const lines = [
    t(locale, 'statsParticipants', { count: totals.participants }),
    t(locale, 'statsClown', { count: totals.positive }),
    t(locale, 'statsUnclown', { count: totals.negative }),
    t(locale, 'statsNet', { count: totals.net }),
    t(locale, 'statsRanked', { count: stats.total }),
  ];
  if (resetAt > 0) {
    const date = new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(resetAt));
    lines.push(t(locale, 'statsSince', { date }));
  }
  const summary = lines.map((line) => '<li>' + line + '</li>').join('');
  const ranking = stats.rows.map((row, index) => {
    const rank = t(locale, 'rank', {
      rank: rankDecoration(stats.page * PAGE_SIZE + index + 1),
      name: escapeHtml(row.name),
      score: Number(row.score),
    });
    return '<li>' + rank + '</li>';
  }).join('');
  const body = stats.total
    ? '<ul>' + summary + '</ul><ul>' + ranking + '</ul>'
    : '<p>' + t(locale, 'statsEmpty') + '</p>';
  const footer = stats.pages > 1
    ? '<footer><i>' + t(locale, 'statsPage', {
      page: stats.page + 1,
      pages: stats.pages,
    }) + '</i></footer>'
    : '';
  return '<h2>' + escapeHtml(t(locale, 'statsTitle', { group: groupName || t(locale, 'unnamedGroup') })) +
    '</h2>' + body + footer;
}

export async function showGroupStats(message, locale, page = 0) {
  if (!['group', 'supergroup'].includes(message.chat.type)) return;
  const group = await currentGroup(message);
  const resetAt = Number(group?.reset_at ?? 0);
  const stats = await loadStats(String(message.chat.id), resetAt, page);
  return sendRich(message.chat.id, statsHtml(locale, message.chat.title, stats, resetAt), {
    locale,
    replyTo: message.message_id,
    replyMarkup: statsKeyboard(locale, stats.page, stats.pages),
  });
}

export async function handleStatsPage(callback, locale) {
  const match = /^stats:page:(\d{1,6})$/.exec(String(callback.data ?? ''));
  const message = callback.message;
  const page = match ? parsePage(match[1]) : null;
  if (!message || page === null || !['group', 'supergroup'].includes(message.chat.type)) {
    await answerCallback(callback.id);
    return;
  }
  const group = await db.get('SELECT reset_at FROM groups WHERE id = :id', {
    ':id': String(message.chat.id),
  });
  const resetAt = Number(group?.reset_at ?? 0);
  const stats = await loadStats(String(message.chat.id), resetAt, page);
  await answerCallback(callback.id);
  return editRich(message.chat.id, message.message_id, statsHtml(locale, message.chat.title, stats, resetAt), {
    locale,
    replyMarkup: statsKeyboard(locale, stats.page, stats.pages),
  });
}

export async function showPersonalStats(message, locale) {
  if (!['group', 'supergroup'].includes(message.chat.type)) return;
  const target = message.reply_to_message?.from ?? message.from;
  if (!target) {
    return sendRich(message.chat.id, t(locale, 'mystatsUnavailable'), {
      locale,
      replyTo: message.message_id,
    });
  }
  const group = await currentGroup(message);
  const resetAt = Number(group?.reset_at ?? 0);
  const filter = resetAt > 0 ? ' AND voted_at >= :reset' : '';
  const row = await db.get(
    'SELECT COALESCE(SUM(quantity), 0) AS score, ' +
    'COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END), 0) AS positive, ' +
    'COALESCE(-SUM(CASE WHEN quantity < 0 THEN quantity ELSE 0 END), 0) AS negative ' +
    'FROM clown_votes WHERE group_id = :group AND clown_id = :user' + filter,
    resetAt > 0
      ? { ':group': String(message.chat.id), ':user': String(target.id), ':reset': resetAt }
      : { ':group': String(message.chat.id), ':user': String(target.id) },
  );
  const name = [target.first_name, target.last_name].filter(Boolean).join(' ') || target.username || String(target.id);
  const html = '<h2>' + escapeHtml(t(locale, 'myStatsTitle', { name })) + '</h2>' +
    '<ul>' +
    '<li>' + t(locale, 'myStatsScore', { score: Number(row?.score ?? 0) }) + '</li>' +
    '<li>' + t(locale, 'myStatsReceived', { score: Number(row?.positive ?? 0) }) + '</li>' +
    '<li>' + t(locale, 'myStatsRemoved', { score: Number(row?.negative ?? 0) }) + '</li>' +
    '</ul>'
  return sendRich(message.chat.id, html, {
    locale,
    replyTo: message.message_id,
  });
}
