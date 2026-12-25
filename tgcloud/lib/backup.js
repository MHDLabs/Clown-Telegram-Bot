import { db, kv } from 'sdk';
import { ensureTursoSchema, tursoPipeline } from './turso.js';

const TABLES = [
  'groups',
  'users',
  'group_users',
  'user_preferences',
  'clown_votes',
  'clown_cooldown_attempts',
  'webhook_updates',
  'bot_settings',
];
// shortcut: cap one atomic snapshot at 12 MiB; replace with a streaming export if this limit is reached.
const MAX_SNAPSHOT_BYTES = 12 * 1024 * 1024;
const CHUNK_BYTES = 128 * 1024;
const VERIFY_BATCH_SIZE = 20;
const KEEP_BACKUPS = 20;

function quoteIdentifier(value) {
  return '"' + String(value).replaceAll('"', '""') + '"';
}

function quoteLiteral(value) {
  return "'" + String(value).replaceAll("'", "''") + "'";
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    const part = bytes.subarray(offset, Math.min(offset + 8192, bytes.length));
    for (const byte of part) binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function concatenate(chunks) {
  const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function encryptionKey() {
  const encoded = await kv.get('backup_encryption_key', { consistent: true });
  if (typeof encoded !== 'string' || !encoded) {
    throw new Error('Backup encryption key is missing. Run the configure-telegram workflow first.');
  }
  const bytes = base64ToBytes(encoded);
  if (bytes.length !== 32) throw new Error('Backup encryption key has an invalid length.');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function tableColumns(name) {
  const columns = await db.all('PRAGMA table_info(' + quoteIdentifier(name) + ')');
  return columns.map((column) => column.name);
}

async function snapshotSql() {
  const existing = await db.all(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const existingNames = new Set(existing.map((row) => row.name));
  const fields = [];

  for (const name of TABLES) {
    if (!existingNames.has(name)) {
      fields.push(quoteLiteral(name), "json('[]')");
      continue;
    }
    const columns = await tableColumns(name);
    if (!columns.length) {
      fields.push(quoteLiteral(name), "json('[]')");
      continue;
    }
    const pairs = columns.map((column) =>
      quoteLiteral(column) + ', ' + quoteIdentifier(column)
    ).join(', ');
    const expression = '(SELECT json_group_array(json_object(' + pairs + ')) FROM ' + quoteIdentifier(name) + ')';
    fields.push(quoteLiteral(name), 'json(COALESCE(' + expression + ", '[]'))");
  }

  return 'SELECT json_object(' +
    "'schema_version', 2, 'exported_at', " + Date.now() + ', ' +
    "'tables', json_object(" + fields.join(', ') + ')' +
    ') AS snapshot';
}

async function readSnapshot() {
  const row = await db.get(await snapshotSql());
  if (typeof row?.snapshot !== 'string') {
    throw new Error('Telegram database export returned no snapshot.');
  }
  const parsed = JSON.parse(row.snapshot);
  if (parsed?.schema_version !== 2 || !parsed.tables) {
    throw new Error('Telegram database export is invalid.');
  }
  return row.snapshot;
}

async function loadTursoConfig() {
  const [url, token] = await Promise.all([
    kv.get('turso_database_url', { consistent: true }),
    kv.get('turso_auth_token', { consistent: true }),
  ]);
  if (typeof url !== 'string' || typeof token !== 'string' || !url || !token) {
    throw new Error('Turso backup is not configured. Configure the bot before deploying.');
  }
  return { url, token };
}

async function insertChunkBatch(config, backupId, chunks, start) {
  const statements = chunks.map((content, index) => ({
    sql: 'INSERT INTO backup_chunks (backup_id, chunk_index, content) VALUES (?, ?, ?)',
    args: [backupId, start + index, content],
    wantRows: false,
  }));
  await tursoPipeline(config, statements);
}

async function pruneOldBackups(config) {
  const result = await tursoPipeline(config, [{
    sql: 'SELECT id FROM backup_snapshots WHERE status = ? ORDER BY created_at DESC LIMIT -1 OFFSET ?',
    args: ['complete', KEEP_BACKUPS],
  }]);
  const ids = result[0]?.rows?.map((row) => row[0]).filter((id) => typeof id === 'string') ?? [];
  for (let offset = 0; offset < ids.length; offset += 20) {
    const batch = ids.slice(offset, offset + 20);
    const placeholders = batch.map(() => '?').join(', ');
    await tursoPipeline(config, [
      {
        sql: 'DELETE FROM backup_chunks WHERE backup_id IN (' + placeholders + ')',
        args: batch,
        wantRows: false,
      },
      {
        sql: 'DELETE FROM backup_snapshots WHERE id IN (' + placeholders + ') AND status = ?',
        args: [...batch, 'complete'],
        wantRows: false,
      },
    ]);
  }
}

async function readEncryptedBackup(config, backupId, allowUploading = false) {
  const metadata = await tursoPipeline(config, [{
    sql: "SELECT size_bytes, cipher_size_bytes, sha256, chunk_count, encryption_iv " +
      "FROM backup_snapshots WHERE id = ? AND status IN (" + (allowUploading ? "'uploading', 'complete'" : "'complete'") + ")",
    args: [backupId],
  }]);
  const row = metadata[0]?.rows?.[0];
  if (!row) throw new Error('A complete backup with that ID was not found.');

  const sizeBytes = Number(row[0]);
  const cipherSizeBytes = Number(row[1]);
  const expectedHash = String(row[2]);
  const chunkCount = Number(row[3]);
  const iv = base64ToBytes(String(row[4]));
  if (
    !Number.isSafeInteger(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_SNAPSHOT_BYTES ||
    !Number.isSafeInteger(cipherSizeBytes) ||
    cipherSizeBytes !== sizeBytes + 16 ||
    !Number.isSafeInteger(chunkCount) ||
    chunkCount < 1 ||
    iv.length !== 12
  ) {
    throw new Error('Backup metadata is invalid or exceeds the supported size.');
  }

  const rows = [];
  for (let offset = 0; offset < chunkCount; offset += 20) {
    const result = await tursoPipeline(config, [{
      sql: 'SELECT chunk_index, content FROM backup_chunks WHERE backup_id = ? ' +
        'AND chunk_index >= ? ORDER BY chunk_index LIMIT 20',
      args: [backupId, offset],
    }]);
    rows.push(...(result[0]?.rows ?? []));
  }
  if (rows.length !== chunkCount) throw new Error('Backup verification failed: chunk count mismatch.');

  const cipherBytes = concatenate(rows.map((item, index) => {
    if (Number(item[0]) !== index || typeof item[1] !== 'string') {
      throw new Error('Backup verification failed: a chunk is missing or out of order.');
    }
    return base64ToBytes(item[1]);
  }));
  if (cipherBytes.length !== cipherSizeBytes) {
    throw new Error('Backup verification failed: encrypted size does not match.');
  }

  let plainBytes;
  try {
    plainBytes = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      await encryptionKey(),
      cipherBytes,
    ));
  } catch {
    throw new Error('Backup authentication failed. The encryption key may be wrong or data was modified.');
  }

  if (plainBytes.length !== sizeBytes || await sha256(plainBytes) !== expectedHash) {
    throw new Error('Backup verification failed: SHA-256 does not match.');
  }
  const snapshot = JSON.parse(new TextDecoder().decode(plainBytes));
  if (snapshot?.schema_version !== 2 || !snapshot.tables) {
    throw new Error('The backup format is not supported by this restore task.');
  }
  return snapshot;
}

export async function createBackup(commitSha = 'manual') {
  const config = await loadTursoConfig();
  await ensureTursoSchema(config);

  const snapshot = await readSnapshot();
  const plainBytes = new TextEncoder().encode(snapshot);
  if (!plainBytes.length || plainBytes.length > MAX_SNAPSHOT_BYTES) {
    throw new Error('Snapshot is empty or exceeds the safe 12 MiB backup limit.');
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBytes = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await encryptionKey(),
    plainBytes,
  ));
  const id = crypto.randomUUID();
  const digest = await sha256(plainBytes);
  const chunks = [];
  for (let offset = 0; offset < cipherBytes.length; offset += CHUNK_BYTES) {
    chunks.push(cipherBytes.subarray(offset, Math.min(offset + CHUNK_BYTES, cipherBytes.length)));
  }
  const base64Chunks = chunks.map(bytesToBase64);
  const ivBase64 = bytesToBase64(iv);

  await tursoPipeline(config, [{
    sql: 'INSERT INTO backup_snapshots ' +
      '(id, created_at, commit_sha, size_bytes, cipher_size_bytes, sha256, ' +
      "chunk_count, schema_version, encryption_iv, status) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, 2, ?, 'uploading')",
    args: [
      id,
      Date.now(),
      String(commitSha).slice(0, 64),
      plainBytes.length,
      cipherBytes.length,
      digest,
      chunks.length,
      ivBase64,
    ],
    wantRows: false,
  }]);

  for (let index = 0; index < base64Chunks.length; index += VERIFY_BATCH_SIZE) {
    await insertChunkBatch(config, id, base64Chunks.slice(index, index + VERIFY_BATCH_SIZE), index);
  }

  // Read back every encrypted chunk, authenticate it, and verify the plaintext digest before marking complete.
  const verified = await readEncryptedBackup(config, id, true);
  if (verified.exported_at !== JSON.parse(snapshot).exported_at) {
    throw new Error('Backup verification failed: snapshot metadata changed.');
  }

  await tursoPipeline(config, [{
    sql: "UPDATE backup_snapshots SET status = 'complete' WHERE id = ? AND status = 'uploading'",
    args: [id],
    wantRows: false,
  }]);

  try {
    await pruneOldBackups(config);
  } catch {
    console.warn('Backup retention cleanup failed; verified backup remains complete.');
  }

  console.info('Encrypted backup verified', JSON.stringify({
    id,
    bytes: plainBytes.length,
    chunks: chunks.length,
    sha256: digest,
    commit: String(commitSha).slice(0, 12),
  }));
  return { id, bytes: plainBytes.length, chunks: chunks.length, sha256: digest };
}

export async function restoreBackup(backupId) {
  const config = await loadTursoConfig();
  const snapshot = await readEncryptedBackup(config, backupId);
  const tables = snapshot.tables;

  const tableMap = {
    groups: 'groups',
    users: 'users',
    group_users: 'group_users',
    user_preferences: 'user_preferences',
    clown_votes: 'clown_votes',
    clown_cooldown_attempts: 'clown_cooldown_attempts',
    webhook_updates: 'webhook_updates',
    bot_settings: 'bot_settings',
  };
  const order = [
    'webhook_updates',
    'clown_cooldown_attempts',
    'clown_votes',
    'group_users',
    'user_preferences',
    'users',
    'groups',
    'bot_settings',
  ];

  const prepared = {};
  for (const name of order) {
    const rows = tables[name];
    if (!Array.isArray(rows)) {
      throw new Error('Backup is missing the required table ' + name + '.');
    }
    const columns = await tableColumns(tableMap[name]);
    const safeColumns = columns.filter((column) =>
      rows.length === 0 || Object.hasOwn(rows[0], column)
    );
    for (const item of rows) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Backup contains an invalid row in ' + name + '.');
      }
      if (safeColumns.some((column) => !Object.hasOwn(item, column))) {
        throw new Error('Backup contains inconsistent columns in ' + name + '.');
      }
    }
    prepared[name] = { rows, safeColumns };
  }

  for (const name of order) {
    await db.run('DELETE FROM ' + quoteIdentifier(tableMap[name]));
  }

  for (const name of [...order].reverse()) {
    const { rows, safeColumns } = prepared[name];
    if (rows.length === 0 || safeColumns.length === 0) continue;

    const columnSql = safeColumns.map(quoteIdentifier).join(', ');
    for (let offset = 0; offset < rows.length; offset += 30) {
      const batch = rows.slice(offset, offset + 30);
      const params = {};
      let parameterIndex = 0;
      const tuples = batch.map((item) => {
        const placeholders = safeColumns.map((column) => {
          const key = ':p' + parameterIndex++;
          params[key] = item[column] ?? null;
          return key;
        });
        return '(' + placeholders.join(', ') + ')';
      });
      const sql = 'INSERT INTO ' + quoteIdentifier(tableMap[name]) +
        ' (' + columnSql + ') VALUES ' + tuples.join(', ');
      await db.run(sql, params);
    }
  }

  const restored = {};
  for (const name of order) {
    const row = await db.get(
      'SELECT COUNT(*) AS count FROM ' + quoteIdentifier(tableMap[name]),
    );
    restored[name] = Number(row?.count ?? 0);
  }
  return { backupId, restored };
}
