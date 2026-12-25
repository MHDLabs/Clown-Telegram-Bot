import { db } from 'sdk';
import { eq } from 'sdk/db';
import { groups, users, groupUsers, cooldownAttempts, clownVotes, botSettings } from '../schema.js';

export function isGroup(chat) {
  return chat?.type === 'group' || chat?.type === 'supergroup';
}

export async function rememberUser(chat, user) {
  if (!isGroup(chat) || !user || user.is_bot) return;
  const chatId = String(chat.id);
  const userId = String(user.id);
  const now = Date.now();
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || userId;
  await db.insert(users).values({ id: userId, name, username: user.username ?? null })
    .onConflictDoUpdate({
      target: users.id,
      set: { name, username: user.username ?? null },
    }).run();

  await db.insert(groupUsers).values({
    id: chatId + ':' + userId,
    chatId,
    userId,
    name,
    username: user.username ?? null,
    lastSeenAt: now,
  }).onConflictDoUpdate({
    target: groupUsers.id,
    set: { name, username: user.username ?? null, lastSeenAt: now },
  }).run();
}

export async function rememberMessage(message) {
  const chat = message.chat;
  if (!isGroup(chat)) {
    if (message.from && !message.from.is_bot) {
      const userId = String(message.from.id);
      const name = [message.from.first_name, message.from.last_name].filter(Boolean).join(' ') || message.from.username || userId;
      await db.insert(users).values({ id: userId, name, username: message.from.username ?? null })
        .onConflictDoUpdate({
          target: users.id,
          set: { name, username: message.from.username ?? null },
        }).run();
    }
    return;
  }

  const chatId = String(chat.id);
  const now = Date.now();
  await db.insert(groups).values({
    id: chatId, name: chat.title ?? null, type: chat.type, status: 'active', lastActiveAt: now,
  }).onConflictDoUpdate({
    target: groups.id,
    set: { name: chat.title ?? null, type: chat.type, status: 'active', lastActiveAt: now },
  }).run();

  if (message.from) await rememberUser(chat, message.from);
  if (message.reply_to_message?.from) await rememberUser(chat, message.reply_to_message.from);
}

export async function rememberBotMembership(update) {
  const chat = update.chat;
  if (!isGroup(chat)) return;
  const member = update.new_chat_member;
  const status = member?.status;
  const active = ['member', 'administrator', 'creator'].includes(status) ||
    (status === 'restricted' && member?.is_member === true);
  const now = Date.now();
  await db.insert(groups).values({
    id: String(chat.id), name: chat.title ?? null, type: chat.type,
    status: active ? 'active' : 'left', lastActiveAt: now,
  }).onConflictDoUpdate({
    target: groups.id,
    set: { name: chat.title ?? null, type: chat.type, status: active ? 'active' : 'left', lastActiveAt: now },
  }).run();
}

export async function rememberChatMember(update) {
  if (isGroup(update.chat) && update.new_chat_member?.user) {
    await rememberUser(update.chat, update.new_chat_member.user);
  }
}

function mergeIds() {
  return [...new Set([...arguments].flatMap((list) => Array.isArray(list) ? list.filter(Boolean) : []))];
}

export async function migrateGroup(message) {
  if (!isGroup(message?.chat)) return;
  let sourceId;
  let destinationId;
  if (message.migrate_to_chat_id !== undefined) {
    sourceId = String(message.chat.id);
    destinationId = String(message.migrate_to_chat_id);
  } else if (message.migrate_from_chat_id !== undefined) {
    sourceId = String(message.migrate_from_chat_id);
    destinationId = String(message.chat.id);
  } else {
    return;
  }
  if (sourceId === destinationId) return;
  const marker = 'group-migrated:' + sourceId + ':' + destinationId;
  if (await db.get('SELECT 1 AS done FROM bot_settings WHERE key = :key', { ':key': marker })) return;

  const source = await db.select().from(groups).where(eq(groups.id, sourceId)).get();
  const destination = await db.select().from(groups).where(eq(groups.id, destinationId)).get();
  if (!source) {
    if (message.migrate_from_chat_id !== undefined || message.migrate_to_chat_id !== undefined) {
      await db.insert(groups).values({
        id: destinationId,
        name: message.chat.title ?? destination?.name ?? null,
        type: 'supergroup',
        status: 'active',
        lastActiveAt: Date.now(),
      }).onConflictDoUpdate({
        target: groups.id,
        set: {
          name: message.chat.title ?? destination?.name ?? null,
          type: 'supergroup',
          status: 'active',
          lastActiveAt: Date.now(),
        },
      }).run();
    }
    return;
  }

  const merged = {
    id: destinationId,
    name: message.chat.title ?? destination?.name ?? source.name,
    type: 'supergroup',
    status: 'active',
    lastActiveAt: Date.now(),
    cooldown: destination?.cooldown ?? source.cooldown ?? null,
    resetAt: Math.max(source.resetAt ?? 0, destination?.resetAt ?? 0) || null,
    gifIds: mergeIds(source.gifIds, destination?.gifIds),
    stickerIds: mergeIds(source.stickerIds, destination?.stickerIds),
    unclownGifIds: mergeIds(source.unclownGifIds, destination?.unclownGifIds),
    unclownStickerIds: mergeIds(source.unclownStickerIds, destination?.unclownStickerIds),
  };
  await db.insert(groups).values(merged).onConflictDoUpdate({
    target: groups.id,
    set: {
      name: merged.name,
      type: merged.type,
      status: merged.status,
      lastActiveAt: merged.lastActiveAt,
      cooldown: merged.cooldown,
      resetAt: merged.resetAt,
      gifIds: merged.gifIds,
      stickerIds: merged.stickerIds,
      unclownGifIds: merged.unclownGifIds,
      unclownStickerIds: merged.unclownStickerIds,
    },
  }).run();

  await db.run(
    'INSERT INTO group_users (id, chat_id, user_id, name, username, last_seen_at) ' +
    'SELECT :destination || ":" || user_id, :destination, user_id, name, username, last_seen_at ' +
    'FROM group_users WHERE chat_id = :source ' +
    'ON CONFLICT(id) DO UPDATE SET last_seen_at = max(group_users.last_seen_at, excluded.last_seen_at), ' +
    'name = excluded.name, username = excluded.username',
    { ':destination': destinationId, ':source': sourceId },
  );
  await db.run(
    'INSERT INTO clown_cooldown_attempts (group_id, voter_id, attempts, expires_at) ' +
    'SELECT :destination, voter_id, attempts, expires_at ' +
    'FROM clown_cooldown_attempts WHERE group_id = :source ' +
    'ON CONFLICT(group_id, voter_id) DO UPDATE SET attempts = max(clown_cooldown_attempts.attempts, excluded.attempts), ' +
    'expires_at = max(clown_cooldown_attempts.expires_at, excluded.expires_at)',
    { ':destination': destinationId, ':source': sourceId },
  );
  await db.update(clownVotes).set({ groupId: destinationId }).where(eq(clownVotes.groupId, sourceId)).run();
  await db.delete(groupUsers).where(eq(groupUsers.chatId, sourceId)).run();
  await db.delete(cooldownAttempts).where(eq(cooldownAttempts.groupId, sourceId)).run();
  await db.delete(groups).where(eq(groups.id, sourceId)).run();
  await db.insert(botSettings).values({ key: marker, value: String(Date.now()) })
    .onConflictDoUpdate({ target: botSettings.key, set: { value: String(Date.now()) } }).run();
}
