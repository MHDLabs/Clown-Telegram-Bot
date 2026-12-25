import { index, integer, json, table, text, uniqueIndex } from 'sdk/db';

export const groups = table('groups', {
  id: text('id').primaryKey(),
  name: text('name'),
  type: text('type').notNull().default('unknown'),
  status: text('status').notNull().default('unknown'),
  lastActiveAt: integer('last_active_at').notNull().default(0),
  cooldown: integer('cooldown_ms'),
  resetAt: integer('reset_at'),
  gifIds: json('gif_ids').default([]),
  stickerIds: json('sticker_ids').default([]),
  unclownGifIds: json('unclown_gif_ids').default([]),
  unclownStickerIds: json('unclown_sticker_ids').default([]),
}, (t) => ({
  activity: index('groups_status_activity_idx').on(t.status, t.lastActiveAt),
}));

export const users = table('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  username: text('username'),
});

export const groupUsers = table('group_users', {
  id: text('id').primaryKey(),
  chatId: text('chat_id').notNull(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  username: text('username'),
  lastSeenAt: integer('last_seen_at').notNull(),
}, (t) => ({
  recent: index('group_users_chat_last_seen_idx').on(t.chatId, t.lastSeenAt),
}));

export const userPreferences = table('user_preferences', {
  userId: text('user_id').primaryKey(),
  locale: text('locale').notNull().default('fa'),
});

export const clownVotes = table('clown_votes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  updateId: integer('update_id').unique(),
  voterId: text('voter_id'),
  clownId: text('clown_id').notNull(),
  groupId: text('group_id').notNull(),
  votedAt: integer('voted_at').notNull(),
  quantity: integer('quantity').notNull().default(1),
}, (t) => ({
  groupVoterTime: index('clown_votes_group_voter_idx').on(t.groupId, t.voterId, t.votedAt),
  group: index('clown_votes_group_idx').on(t.groupId),
}));

export const cooldownAttempts = table('clown_cooldown_attempts', {
  groupId: text('group_id').notNull(),
  voterId: text('voter_id').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: integer('expires_at').notNull(),
  lastUpdateId: integer('last_update_id'),
}, (t) => ({
  uniqueVoter: uniqueIndex('clown_cooldown_attempts_group_voter_idx').on(t.groupId, t.voterId),
  expires: index('clown_cooldown_attempts_expires_at_idx').on(t.expiresAt),
}));

export const webhookUpdates = table('webhook_updates', {
  updateId: integer('update_id').primaryKey(),
  status: text('status').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => ({
  updated: index('webhook_updates_updated_at_idx').on(t.updatedAt),
}));

export const botSettings = table('bot_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
