import { api, db, kv } from 'sdk';
import { eq } from 'sdk/db';
import { clownVotes, cooldownAttempts, groups } from '../schema.js';
import { rememberUser } from './groups.js';
import { escapeHtml, t } from './text.js';
import { getLegacyMediaId, getSendableMediaIds, matchesStoredMediaId } from './fileId.js';
import { sendRich, sendText } from './replies.js';

const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000;
const MIN_RESTRICTION_SECONDS = 30;

async function sendVoteMessage(message, key, locale, values = {}) {
  return sendRich(message.chat.id, t(locale, key, values), {
    locale,
    replyTo: message.message_id,
  });
}

async function cooldownAttempt(groupId, voterId, expiresAt, updateId) {
  const now = Date.now();
  await db.run('DELETE FROM clown_cooldown_attempts WHERE expires_at <= :now', {
    ':now': now,
  });
  const result = await db.run(
    'INSERT INTO clown_cooldown_attempts ' +
    '(group_id, voter_id, attempts, expires_at, last_update_id) ' +
    'VALUES (:group, :voter, 1, :expires, :update) ' +
    'ON CONFLICT(group_id, voter_id) DO UPDATE SET ' +
    'attempts = CASE WHEN clown_cooldown_attempts.expires_at <= :now THEN 1 ' +
    'WHEN clown_cooldown_attempts.last_update_id = excluded.last_update_id ' +
    'THEN clown_cooldown_attempts.attempts ' +
    'ELSE clown_cooldown_attempts.attempts + 1 END, ' +
    'expires_at = excluded.expires_at, last_update_id = excluded.last_update_id ' +
    'RETURNING attempts',
    {
      ':group': groupId,
      ':voter': voterId,
      ':expires': expiresAt,
      ':update': updateId,
      ':now': now,
    },
  );
  return Number(result.rows?.[0]?.attempts ?? 1);
}

async function restrictRepeatedVoter(chatId, groupType, voterId, expiresAt) {
  if (
    groupType !== 'supergroup' ||
    expiresAt - Date.now() <= MIN_RESTRICTION_SECONDS * 1000
  ) return;

  try {
    const member = await api.getChatMember({
      chat_id: chatId,
      user_id: Number(voterId),
    });
    if (member.status !== 'member') return;

    const botId = await kv.get('bot_id');
    if (!botId) return;
    const bot = await api.getChatMember({
      chat_id: chatId,
      user_id: Number(botId),
    });
    if (bot.status !== 'administrator' || !bot.can_restrict_members) return;

    await api.restrictChatMember({
      chat_id: chatId,
      user_id: Number(voterId),
      permissions: {
        can_send_messages: false,
        can_send_audios: false,
        can_send_documents: false,
        can_send_photos: false,
        can_send_videos: false,
        can_send_video_notes: false,
        can_send_voice_notes: false,
        can_send_polls: false,
        can_send_other_messages: false,
        can_add_web_page_previews: false,
      },
      until_date: Math.floor(expiresAt / 1000),
      use_independent_chat_permissions: true,
    });
  } catch {
    // Missing moderation rights must not prevent the cooldown response.
  }
}

export async function vote(message, updateId, quantity, locale) {
  const chat = message.chat;
  const voter = message.from;
  const reply = message.reply_to_message;
  const target = reply?.forum_topic_created ? undefined : reply?.from;

  if (!reply || !target) {
    await sendVoteMessage(message, 'voteUsage', locale);
    return;
  }
  if (!voter) {
    await sendVoteMessage(message, 'voteMissing', locale);
    return;
  }
  if (target.id === voter.id) {
    await sendVoteMessage(message, 'voteSelf', locale);
    return;
  }
  const botId = await kv.get('bot_id');
  if (target.is_bot || (botId && String(target.id) === String(botId))) {
    await sendVoteMessage(message, 'voteBot', locale);
    return;
  }
  if (!Number.isSafeInteger(updateId) || updateId < 0) {
    throw new Error('Telegram update ID is missing or invalid.');
  }

  await rememberUser(chat, voter);
  await rememberUser(chat, target);

  const groupId = String(chat.id);
  const voterId = String(voter.id);
  const targetId = String(target.id);
  const now = Date.now();
  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  const cooldown = Number(group?.cooldown ?? DEFAULT_COOLDOWN_MS);

  const inserted = await db.run(
    'INSERT INTO clown_votes ' +
    '(update_id, voter_id, clown_id, group_id, voted_at, quantity) ' +
    'SELECT :update, :voter, :target, :group, :now, :quantity ' +
    'WHERE NOT EXISTS (' +
    'SELECT 1 FROM clown_votes WHERE group_id = :group ' +
    'AND voter_id = :voter AND voted_at > :cutoff' +
    ') ON CONFLICT(update_id) DO NOTHING',
    {
      ':update': updateId,
      ':voter': voterId,
      ':target': targetId,
      ':group': groupId,
      ':now': now,
      ':quantity': quantity,
      ':cutoff': now - cooldown,
    },
  );

  if (inserted.rowsAffected > 0) {
    const targetName = [target.first_name, target.last_name]
      .filter(Boolean).join(' ') || target.username || targetId;
    const voterName = [voter.first_name, voter.last_name]
      .filter(Boolean).join(' ') || voter.username || voterId;
    return sendRich(chat.id, t(locale, quantity > 0 ? 'voteClown' : 'voteUnclown', {
      target: escapeHtml(targetName),
      voter: escapeHtml(voterName),
    }), {
      locale,
      replyTo: message.message_id,
    });
  }

  const duplicate = await db.get(
    'SELECT id FROM clown_votes WHERE update_id = :update',
    { ':update': updateId },
  );
  if (duplicate) return;

  const last = await db.get(
    'SELECT voted_at FROM clown_votes WHERE group_id = :group ' +
    'AND voter_id = :voter ORDER BY voted_at DESC LIMIT 1',
    {
      ':group': groupId,
      ':voter': voterId,
    },
  );
  const expiresAt = Number(last?.voted_at ?? now) + cooldown;

  if (quantity > 0 && last) {
    const attempts = await cooldownAttempt(groupId, voterId, expiresAt, updateId);
    if (attempts >= 2) {
      await restrictRepeatedVoter(chat.id, chat.type, voterId, expiresAt);
    }
  }

  const waitMinutes = Math.max(1, Math.ceil((expiresAt - now) / 60_000));
  return sendVoteMessage(message, 'cooldown', locale, { minutes: waitMinutes });
}

export function matchMediaAction(group, fileId) {
  if (!fileId || !group) return null;
  const legacyId = getLegacyMediaId(fileId);
  const matches = (list) => Array.isArray(list) &&
    list.some((storedId) => matchesStoredMediaId(storedId, fileId, legacyId));

  if (matches(group.gifIds) || matches(group.stickerIds)) return 'clown';
  if (matches(group.unclownGifIds) || matches(group.unclownStickerIds)) return 'unclown';
  return null;
}

export async function matchAndVoteMedia(message, updateId, locale) {
  if (!message.chat || !message.from) return false;
  const fileId = message.animation?.file_id ?? message.sticker?.file_id;
  if (!fileId) return false;

  const group = await db.select().from(groups)
    .where(eq(groups.id, String(message.chat.id))).get();
  const action = matchMediaAction(group, fileId);
  if (!action) return false;

  await vote(message, updateId, action === 'clown' ? 1 : -1, locale);
  return true;
}

export async function sendConfiguredMedia(message, kind, locale) {
  const group = await db.select().from(groups)
    .where(eq(groups.id, String(message.chat.id))).get();
  const stored = kind === 'gif' ? group?.gifIds : group?.stickerIds;
  const values = Array.isArray(stored) ? stored : [];
  const mediaIds = getSendableMediaIds(values);

  if (!mediaIds.length) {
    return sendText(message.chat.id, values.length ? t(locale, 'mediaFailed') : t(locale, 'mediaEmpty'), {
      replyTo: message.message_id,
    });
  }

  let failed = 0;
  for (const fileId of mediaIds) {
    try {
      if (kind === 'gif') {
        await api.sendAnimation({ chat_id: message.chat.id, animation: fileId });
      } else {
        await api.sendSticker({ chat_id: message.chat.id, sticker: fileId });
      }
    } catch {
      failed += 1;
    }
  }

  if (failed || values.length > mediaIds.length) {
    return sendText(message.chat.id, t(locale, 'mediaFailed'), {
      replyTo: message.message_id,
    });
  }
  return null;
}
