import { api, db, kv } from 'sdk';
import { eq, sql } from 'sdk/db';
import {
  groups,
  users,
  userPreferences,
  clownVotes,
  cooldownAttempts,
  webhookUpdates,
  botSettings,
  groupUsers,
} from '../schema.js';

const TABLES = new Set([
  'groups',
  'users',
  'user_preferences',
  'clown_votes',
  'clown_cooldown_attempts',
  'webhook_updates',
  'bot_settings',
]);

function parseArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function number(value, fallback = 0) {
  const result = Number(value);
  return Number.isSafeInteger(result) ? result : fallback;
}

function mapRows(table, rows) {
  switch (table) {
    case 'groups':
      return rows.map((row) => ({
        id: String(row.id),
        name: row.name ?? null,
        type: 'unknown',
        status: 'unknown',
        lastActiveAt: 0,
        cooldown: (row.cooldown_ms ?? row.cooldown) == null ? null : number(row.cooldown_ms ?? row.cooldown),
        resetAt: row.reset_at == null ? null : number(row.reset_at),
        gifIds: parseArray(row.gif_ids),
        stickerIds: parseArray(row.sticker_ids),
        unclownGifIds: parseArray(row.unclown_gif_ids),
        unclownStickerIds: parseArray(row.unclown_sticker_ids),
      }));
    case 'users':
      return rows.map((row) => ({
        id: String(row.id),
        name: String(row.name ?? row.id),
        username: null,
      }));
    case 'user_preferences':
      return rows.map((row) => ({
        userId: String(row.user_id),
        locale: row.locale === 'en' ? 'en' : 'fa',
      }));
    case 'clown_votes':
      return rows.map((row) => ({
        id: number(row.id),
        updateId: null,
        voterId: row.voter_id == null ? null : String(row.voter_id),
        clownId: String(row.clown_id),
        groupId: String(row.group_id),
        votedAt: number(row.voted_at),
        quantity: number(row.quantity, 1),
      }));
    case 'clown_cooldown_attempts':
      return rows.map((row) => ({
        groupId: String(row.group_id),
        voterId: String(row.voter_id),
        attempts: number(row.attempts),
        expiresAt: number(row.expires_at),
        lastUpdateId: null,
      }));
    case 'webhook_updates':
      return rows.map((row) => ({
        updateId: number(row.update_id),
        status: row.status === 'processed' ? 'processed' : 'processing',
        updatedAt: number(row.updated_at),
      }));
    case 'bot_settings':
      return rows.map((row) => ({
        key: String(row.key),
        value: String(row.value ?? ''),
      }));
    default:
      throw new Error('Unsupported legacy table.');
  }
}

async function stageImportedKeys(table, rows) {
  const values = rows.map((row) => {
    switch (table) {
      case 'groups':
      case 'users':
        return [table, String(row.id), ''];
      case 'user_preferences':
        return [table, String(row.user_id), ''];
      case 'clown_votes':
        return [table, String(row.id), ''];
      case 'clown_cooldown_attempts':
        return [table, String(row.group_id), String(row.voter_id)];
      case 'webhook_updates':
        return [table, String(row.update_id), ''];
      case 'bot_settings':
        return [table, String(row.key), ''];
      default:
        throw new Error('Unsupported staging table.');
    }
  });

  for (let offset = 0; offset < values.length; offset += 40) {
    const batch = values.slice(offset, offset + 40);
    const params = {};
    let index = 0;
    const tuples = batch.map(([tableName, key1, key2]) => {
      const first = ':table' + index;
      const second = ':key1_' + index;
      const third = ':key2_' + index;
      params[first] = tableName;
      params[second] = key1;
      params[third] = key2;
      index += 1;
      return '(' + first + ', ' + second + ', ' + third + ')';
    });
    await db.run(
      'INSERT INTO legacy_import_keys (table_name, key1, key2) VALUES ' + tuples.join(', ') +
      ' ON CONFLICT(table_name, key1, key2) DO NOTHING',
      params,
    );
  }
}

async function pruneMissingRows() {
  const targets = {
    groups: ['groups', 'id'],
    users: ['users', 'id'],
    user_preferences: ['user_preferences', 'user_id'],
    clown_votes: ['clown_votes', 'id'],
    clown_cooldown_attempts: ['clown_cooldown_attempts', null],
    webhook_updates: ['webhook_updates', 'update_id'],
    bot_settings: ['bot_settings', 'key'],
  };

  for (const [table, [target, key]] of Object.entries(targets)) {
    if (table === 'clown_cooldown_attempts') {
      await db.run(
        'DELETE FROM ' + target + ' WHERE NOT EXISTS (' +
        'SELECT 1 FROM legacy_import_keys k WHERE k.table_name = :table ' +
        'AND k.key1 = ' + target + '.group_id AND k.key2 = ' + target + '.voter_id)',
        { ':table': table },
      );
    } else {
      await db.run(
        'DELETE FROM ' + target + ' WHERE NOT EXISTS (' +
        'SELECT 1 FROM legacy_import_keys k WHERE k.table_name = :table ' +
        'AND k.key1 = CAST(' + target + '.' + key + ' AS TEXT))',
        { ':table': table },
      );
    }
  }
}

async function insertRows(table, rows) {
  const mapped = mapRows(table, rows);
  if (!mapped.length) return 0;

  switch (table) {
    case 'groups':
      await db.insert(groups).values(mapped).onConflictDoUpdate({
        target: groups.id,
        set: {
          name: sql.raw('excluded.name'),
          type: sql.raw("CASE WHEN groups.type = 'unknown' THEN excluded.type ELSE groups.type END"),
          status: sql.raw("CASE WHEN groups.status IN ('active', 'left') THEN groups.status ELSE excluded.status END"),
          lastActiveAt: sql.raw('max(groups.last_active_at, excluded.last_active_at)'),
          cooldown: sql.raw('excluded.cooldown_ms'),
          resetAt: sql.raw('excluded.reset_at'),
          gifIds: sql.raw('excluded.gif_ids'),
          stickerIds: sql.raw('excluded.sticker_ids'),
          unclownGifIds: sql.raw('excluded.unclown_gif_ids'),
          unclownStickerIds: sql.raw('excluded.unclown_sticker_ids'),
        },
      }).run();
      break;
    case 'users':
      await db.insert(users).values(mapped).onConflictDoUpdate({
        target: users.id,
        set: { name: sql.raw('excluded.name'), username: sql.raw('excluded.username') },
      }).run();
      break;
    case 'user_preferences':
      await db.insert(userPreferences).values(mapped).onConflictDoUpdate({
        target: userPreferences.userId,
        set: { locale: sql.raw('excluded.locale') },
      }).run();
      break;
    case 'clown_votes':
      await db.insert(clownVotes).values(mapped).onConflictDoUpdate({
        target: clownVotes.id,
        set: {
          voterId: sql.raw('excluded.voter_id'),
          clownId: sql.raw('excluded.clown_id'),
          groupId: sql.raw('excluded.group_id'),
          votedAt: sql.raw('excluded.voted_at'),
          quantity: sql.raw('excluded.quantity'),
        },
      }).run();
      break;
    case 'clown_cooldown_attempts':
      await db.insert(cooldownAttempts).values(mapped).onConflictDoUpdate({
        target: [cooldownAttempts.groupId, cooldownAttempts.voterId],
        set: {
          attempts: sql.raw('excluded.attempts'),
          expiresAt: sql.raw('excluded.expires_at'),
          lastUpdateId: sql.raw('excluded.last_update_id'),
        },
      }).run();
      break;
    case 'webhook_updates':
      await db.insert(webhookUpdates).values(mapped).onConflictDoUpdate({
        target: webhookUpdates.updateId,
        set: { status: sql.raw('excluded.status'), updatedAt: sql.raw('excluded.updated_at') },
      }).run();
      break;
    case 'bot_settings':
      await db.insert(botSettings).values(mapped).onConflictDoUpdate({
        target: botSettings.key,
        set: { value: sql.raw('excluded.value') },
      }).run();
      break;
  }
  await stageImportedKeys(table, rows);
  return mapped.length;
}

async function buildKnownGroupUsers() {
  await db.run('DELETE FROM group_users');
  await db.run(
    'INSERT INTO group_users (id, chat_id, user_id, name, username, last_seen_at) ' +
    'SELECT activity.chat_id || ":" || activity.user_id, activity.chat_id, activity.user_id, ' +
    'COALESCE(users.name, activity.user_id), users.username, activity.last_seen_at ' +
    'FROM (' +
    'SELECT group_id AS chat_id, clown_id AS user_id, MAX(voted_at) AS last_seen_at ' +
    'FROM clown_votes GROUP BY group_id, clown_id ' +
    'UNION ALL ' +
    'SELECT group_id AS chat_id, voter_id AS user_id, MAX(voted_at) AS last_seen_at ' +
    'FROM clown_votes WHERE voter_id IS NOT NULL GROUP BY group_id, voter_id' +
    ') AS activity LEFT JOIN users ON users.id = activity.user_id ' +
    'GROUP BY activity.chat_id, activity.user_id ' +
    'ON CONFLICT(id) DO UPDATE SET ' +
    'name = excluded.name, username = excluded.username, ' +
    'last_seen_at = max(group_users.last_seen_at, excluded.last_seen_at)',
  );
}



async function refreshGroupStatuses() {
  const botId = Number(await kv.get('bot_id'));
  if (!Number.isSafeInteger(botId) || botId <= 0) {
    throw new Error('Configured Telegram bot ID is missing or invalid.');
  }

  const rows = await db.select({ id: groups.id }).from(groups).all();
  for (let offset = 0; offset < rows.length; offset += 10) {
    const batch = rows.slice(offset, offset + 10);
    await Promise.all(batch.map(async (row) => {
      const chatId = Number(row.id);
      if (!Number.isSafeInteger(chatId)) return;

      try {
        const member = await api.getChatMember({
          chat_id: chatId,
          user_id: botId,
        });
        const status = ['member', 'administrator', 'creator'].includes(member.status) ||
          (member.status === 'restricted' && member.is_member === true)
          ? 'active'
          : 'left';
        await db.update(groups).set({ status }).where(eq(groups.id, row.id)).run();
      } catch {
        // Keep unknown status when Telegram cannot verify the bot's membership.
      }
    }));
  }
}

async function counts() {
  return {
    groups: await db.$count(groups),
    users: await db.$count(users),
    user_preferences: await db.$count(userPreferences),
    clown_votes: await db.$count(clownVotes),
    clown_cooldown_attempts: await db.$count(cooldownAttempts),
    webhook_updates: await db.$count(webhookUpdates),
    bot_settings: await db.$count(botSettings),
    group_users: await db.$count(groupUsers),
  };
}

export default async function (input = {}) {
  const alreadyFinalized = await kv.get('legacy_d1_imported') === true;
  if (alreadyFinalized && input.refresh !== true) {
    throw new Error('A legacy D1 import has already been finalized for this bot. Use the cutover refresh workflow for final D1 sync.');
  }
  if (input.action === 'begin') {
    await db.run(
      'CREATE TABLE IF NOT EXISTS legacy_import_keys (' +
      'table_name TEXT NOT NULL, key1 TEXT NOT NULL, key2 TEXT NOT NULL DEFAULT ' +
      "''" + ', PRIMARY KEY (table_name, key1, key2))',
    );
    await db.run('DELETE FROM legacy_import_keys');
    return { ready: true };
  }

  if (input.action === 'finalize') {
    const expected = input.expectedCounts;
    if (!expected || typeof expected !== 'object') {
      throw new Error('Finalization requires per-table row counts from the final D1 snapshot.');
    }
    await pruneMissingRows();
    await buildKnownGroupUsers();
    await refreshGroupStatuses();
    const result = await counts();
    for (const table of TABLES) {
      const expectedCount = Number(expected[table]);
      if (!Number.isSafeInteger(expectedCount) || expectedCount < 0 || result[table] < expectedCount) {
        throw new Error(
          'Imported row count verification failed for ' + table + ': expected at least ' +
          String(expected[table]) + ', found ' + String(result[table]) + '.',
        );
      }
    }
    await db.run('DELETE FROM legacy_import_keys');
    if (!alreadyFinalized) await kv.set('legacy_d1_imported', true);
    console.info('Legacy D1 import counts verified.', JSON.stringify(result));
    return result;
  }

  const table = String(input.table ?? '');
  const rows = input.rows;
  if (!TABLES.has(table)) throw new Error('Unsupported legacy table.');
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 40) {
    throw new Error('Import batches must contain between 1 and 40 rows.');
  }
  const inserted = await insertRows(table, rows);
  return { table, rows: inserted };
}
