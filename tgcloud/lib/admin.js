import { db } from 'sdk';
import { isGlobalAdmin } from './permissions.js';
import { answerCallback, editRich, keyboard, sendRich } from './replies.js';
import { escapeHtml, t, parsePage } from './text.js';

const GROUP_PAGE_SIZE = 10;
const USER_PAGE_SIZE = 15;

function statusIcon(status) {
  if (status === 'active') return '🟢 ';
  if (status === 'left') return '⚫ ';
  return '❔ ';
}

function groupsKeyboard(locale, rows, page, pages) {
  const buttons = rows.map((row) => [{
    text: statusIcon(row.status) + String(row.name ?? row.id).slice(0, 45),
    callback_data: 'admin:group:' + row.id + ':' + page,
  }]);
  const nav = [];
  if (page > 0) nav.push({ text: t(locale, 'previous'), callback_data: 'admin:groups:' + (page - 1) });
  if (page + 1 < pages) nav.push({ text: t(locale, 'next'), callback_data: 'admin:groups:' + (page + 1) });
  if (nav.length) buttons.push(nav);
  buttons.push([{ text: t(locale, 'close'), callback_data: 'panel:close' }]);
  return keyboard(buttons);
}

async function loadGroups(page) {
  const overview = await db.get(
    'SELECT (SELECT COUNT(*) FROM groups) AS groups, ' +
    '(SELECT COUNT(*) FROM groups WHERE status = :active) AS active, ' +
    '(SELECT COUNT(DISTINCT user_id) FROM group_users) AS users, ' +
    '(SELECT COUNT(*) FROM clown_votes) AS votes',
    { ':active': 'active' },
  );
  const total = Number(overview?.groups ?? 0);
  const pages = Math.max(1, Math.ceil(total / GROUP_PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const rows = await db.all(
    'SELECT id, name, status, last_active_at FROM groups ' +
    'ORDER BY CASE WHEN status = :active THEN 0 WHEN status = :left THEN 1 ELSE 2 END, ' +
    'last_active_at DESC, id ASC LIMIT :limit OFFSET :offset',
    { ':active': 'active', ':left': 'left', ':limit': GROUP_PAGE_SIZE, ':offset': safePage * GROUP_PAGE_SIZE },
  );
  return {
    rows,
    total,
    pages,
    page: safePage,
    active: Number(overview?.active ?? 0),
    users: Number(overview?.users ?? 0),
    votes: Number(overview?.votes ?? 0),
  };
}

function groupListHtml(locale, data) {
  return '<h2>' + escapeHtml(t(locale, 'adminTitle')) + '</h2>' +
    '<blockquote>' +
    escapeHtml(t(locale, 'adminGroups')) + ': ' + data.total +
    '<br>' + escapeHtml(t(locale, 'adminActive')) + ': ' + data.active +
    '<br>' + escapeHtml(t(locale, 'adminUsers', { count: data.users })) +
    '<br>' + escapeHtml(t(locale, 'adminVotes', { count: data.votes })) +
    '</blockquote>' +
    '<p><i>' + escapeHtml(t(locale, 'adminRosterLimit')) + '</i></p>' +
    '<footer><i>' + escapeHtml(t(locale, 'adminGroupsPage', { page: data.page + 1, pages: data.pages })) + '</i></footer>';
}

export async function showAdminPanel(chatId, locale, messageId = null, page = 0) {
  const data = await loadGroups(page);
  const html = groupListHtml(locale, data);
  const replyMarkup = groupsKeyboard(locale, data.rows, data.page, data.pages);
  if (messageId) {
    return editRich(chatId, messageId, html, { locale, replyMarkup });
  }
  return sendRich(chatId, html, { locale, replyMarkup });
}

async function showGroup(chatId, groupId, groupPage, locale, messageId) {
  const group = await db.get('SELECT * FROM groups WHERE id = :id', { ':id': groupId });
  if (!group) {
    return editRich(chatId, messageId, escapeHtml(t(locale, 'adminEmpty')), {
      locale,
      replyMarkup: keyboard([[{ text: t(locale, 'back'), callback_data: 'admin:groups:' + groupPage }]]),
    });
  }
  const counts = await db.get(
    'SELECT (SELECT COUNT(*) FROM group_users WHERE chat_id = :id) AS users, ' +
    '(SELECT COUNT(*) FROM clown_votes WHERE group_id = :id) AS votes',
    { ':id': groupId },
  );
  const statusKey = group.status === 'active' ? 'adminActive' :
    group.status === 'left' ? 'adminLeft' : 'adminUnknown';
  const lastActive = group.last_active_at
    ? new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date(Number(group.last_active_at)))
    : '—';
  const html = '<h2>' + escapeHtml(t(locale, 'adminGroup', { name: group.name ?? group.id })) + '</h2>' +
    '<blockquote>' +
    escapeHtml(t(locale, 'adminStatus', { status: t(locale, statusKey) })) +
    '<br>' + escapeHtml(t(locale, 'adminUsers', { count: Number(counts?.users ?? 0) })) +
    '<br>' + escapeHtml(t(locale, 'adminVotes', { count: Number(counts?.votes ?? 0) })) +
    '<br>' + escapeHtml(lastActive) + '</blockquote>';
  return editRich(chatId, messageId, html, {
    locale,
    replyMarkup: keyboard([
      [{ text: t(locale, 'adminUsersButton'), callback_data: 'admin:users:' + groupId + ':' + groupPage + ':0' }],
      [{ text: t(locale, 'back'), callback_data: 'admin:groups:' + groupPage }],
      [{ text: t(locale, 'close'), callback_data: 'panel:close' }],
    ]),
  });
}

async function showUsers(chatId, groupId, groupPage, page, locale, messageId) {
  const group = await db.get('SELECT id, name, reset_at FROM groups WHERE id = :id', { ':id': groupId });
  if (!group) {
    return editRich(chatId, messageId, escapeHtml(t(locale, 'adminEmpty')), {
      locale,
      replyMarkup: keyboard([[{ text: t(locale, 'back'), callback_data: 'admin:groups:' + groupPage }]]),
    });
  }
  const reset = Number(group.reset_at ?? 0);
  const filter = reset > 0 ? ' AND v.voted_at >= :reset' : '';
  const count = await db.get('SELECT COUNT(*) AS total FROM group_users WHERE chat_id = :id', { ':id': groupId });
  const total = Number(count?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / USER_PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const rows = await db.all(
    'SELECT gu.user_id, gu.name, gu.username, gu.last_seen_at, ' +
    'COALESCE(SUM(CASE WHEN v.quantity > 0 THEN v.quantity ELSE 0 END), 0) AS positive, ' +
    'COALESCE(-SUM(CASE WHEN v.quantity < 0 THEN v.quantity ELSE 0 END), 0) AS negative, ' +
    'COALESCE(SUM(v.quantity), 0) AS score ' +
    'FROM group_users gu LEFT JOIN clown_votes v ON v.group_id = gu.chat_id AND v.clown_id = gu.user_id' + filter +
    ' WHERE gu.chat_id = :id GROUP BY gu.user_id, gu.name, gu.username, gu.last_seen_at ' +
    'ORDER BY score DESC, gu.last_seen_at DESC, gu.user_id ASC LIMIT :limit OFFSET :offset',
    reset > 0
      ? { ':id': groupId, ':reset': reset, ':limit': USER_PAGE_SIZE, ':offset': safePage * USER_PAGE_SIZE }
      : { ':id': groupId, ':limit': USER_PAGE_SIZE, ':offset': safePage * USER_PAGE_SIZE },
  );
  const lines = rows.map((row, index) => {
    const name = row.username ? row.name + ' (@' + row.username + ')' : row.name;
    return (safePage * USER_PAGE_SIZE + index + 1) + '. ' +
      t(locale, 'adminUserLine', {
        name: escapeHtml(name),
        positive: Number(row.positive),
        negative: Number(row.negative),
        score: Number(row.score),
      });
  });
  const list = lines.length
    ? '<ul>' + lines.map((line) => '<li>' + line + '</li>').join('') + '</ul>'
    : '<p>' + escapeHtml(t(locale, 'adminUsersEmpty')) + '</p>';
  const html = '<h2>' + escapeHtml(group.name ?? group.id) + '</h2>' +
    '<footer><i>' + escapeHtml(t(locale, 'adminUsersPage', { page: safePage + 1, pages })) + '</i></footer>' +
    '<p><i>' + escapeHtml(t(locale, 'adminRosterLimit')) + '</i></p>' +
    list;
  const controls = [];
  if (safePage > 0) controls.push({ text: t(locale, 'previous'), callback_data: 'admin:users:' + groupId + ':' + groupPage + ':' + (safePage - 1) });
  if (safePage + 1 < pages) controls.push({ text: t(locale, 'next'), callback_data: 'admin:users:' + groupId + ':' + groupPage + ':' + (safePage + 1) });
  const rowsOfButtons = [];
  if (controls.length) rowsOfButtons.push(controls);
  rowsOfButtons.push([{ text: t(locale, 'back'), callback_data: 'admin:group:' + groupId + ':' + groupPage }]);
  rowsOfButtons.push([{ text: t(locale, 'close'), callback_data: 'panel:close' }]);
  return editRich(chatId, messageId, html, { locale, replyMarkup: keyboard(rowsOfButtons) });
}

export async function handleAdminCommand(message, locale) {
  if (!message.chat || message.chat.type !== 'private') return;
  if (!await isGlobalAdmin(message.from?.id)) {
    return sendRich(message.chat.id, t(locale, 'globalAdminOnly'), { locale, replyTo: message.message_id });
  }
  return showAdminPanel(message.chat.id, locale);
}

export async function handleAdminCallback(callback, locale) {
  const chatId = callback.message?.chat?.id;
  if (!chatId || callback.message.chat.type !== 'private' || !await isGlobalAdmin(callback.from?.id)) {
    await answerCallback(callback.id, t(locale, 'globalAdminOnly'), true);
    return;
  }
  const data = String(callback.data ?? '');
  let match = /^admin:groups:(\d{1,6})$/.exec(data);
  if (match) {
    const page = parsePage(match[1]);
    await answerCallback(callback.id);
    if (page !== null) return showAdminPanel(chatId, locale, callback.message.message_id, page);
    return;
  }
  match = /^admin:group:(-?\d{1,20}):(\d{1,6})$/.exec(data);
  if (match) {
    const page = parsePage(match[2]);
    await answerCallback(callback.id);
    if (page !== null) return showGroup(chatId, match[1], page, locale, callback.message.message_id);
    return;
  }
  match = /^admin:users:(-?\d{1,20}):(\d{1,6}):(\d{1,6})$/.exec(data);
  if (match) {
    const groupPage = parsePage(match[2]);
    const page = parsePage(match[3]);
    await answerCallback(callback.id);
    if (page !== null && groupPage !== null) {
      return showUsers(chatId, match[1], groupPage, page, locale, callback.message.message_id);
    }
    return;
  }
  await answerCallback(callback.id);
}
