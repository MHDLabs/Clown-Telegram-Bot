import { fetch } from 'sdk';

function asUrl(input) {
  const value = String(input ?? '').trim();
  const normalized = value.startsWith('libsql://')
    ? 'https://' + value.slice('libsql://'.length)
    : value;
  const url = new URL(normalized);
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.turso.io') ||
    url.username ||
    url.password
  ) {
    throw new Error('Turso URL must be an HTTPS Turso database URL.');
  }
  url.pathname = '/v2/pipeline';
  url.search = '';
  url.hash = '';
  return url.toString();
}

function encodeValue(value) {
  if (value === null || value === undefined) return { type: 'null' };
  if (typeof value === 'boolean') return { type: 'integer', value: value ? '1' : '0' };
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    return { type: 'integer', value: String(value) };
  }
  if (typeof value === 'number') return { type: 'float', value };
  return { type: 'text', value: String(value) };
}

function decodeValue(value) {
  if (!value || value.type === 'null') return null;
  if (value.type === 'integer') return Number(value.value);
  if (value.type === 'float') return Number(value.value);
  if (value.type === 'text') return value.value;
  if (value.type === 'blob') return value.base64;
  throw new Error('Unsupported Turso response value.');
}

export async function tursoPipeline(config, statements) {
  if (!Array.isArray(statements) || !statements.length) return [];
  const requests = statements.map(({ sql, args = [], wantRows = true }) => ({
    type: 'execute',
    stmt: {
      sql,
      ...(args.length ? { args: args.map(encodeValue) } : {}),
      ...(wantRows === false ? { want_rows: false } : {}),
    },
  }));
  requests.push({ type: 'close' });

  const response = await fetch(asUrl(config.url), {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ baton: null, requests }),
  });
  if (!response.ok) throw new Error('Turso request failed with HTTP ' + response.status);
  const payload = await response.json();
  if (!Array.isArray(payload.results) || payload.results.length !== statements.length + 1) {
    throw new Error('Turso returned an incomplete response.');
  }

  return payload.results.slice(0, statements.length).map((item) => {
    if (item.type !== 'ok' || item.response?.type !== 'execute') {
      throw new Error('Turso rejected a backup database operation.');
    }
    const result = item.response?.result;
    return {
      rows: (result?.rows ?? []).map((row) => row.map(decodeValue)),
      rowsAffected: Number(result?.affected_row_count ?? result?.rows_affected ?? 0),
    };
  });
}

export async function ensureTursoSchema(config) {
  await tursoPipeline(config, [
    {
      sql: 'CREATE TABLE IF NOT EXISTS backup_snapshots (' +
        'id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, commit_sha TEXT, ' +
        'size_bytes INTEGER NOT NULL, cipher_size_bytes INTEGER NOT NULL, ' +
        'sha256 TEXT NOT NULL, chunk_count INTEGER NOT NULL, ' +
        'schema_version INTEGER NOT NULL, encryption_iv TEXT NOT NULL, status TEXT NOT NULL)',
      wantRows: false,
    },
    {
      sql: 'CREATE TABLE IF NOT EXISTS backup_chunks (' +
        'backup_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, content TEXT NOT NULL, ' +
        'PRIMARY KEY (backup_id, chunk_index))',
      wantRows: false,
    },
  ]);
}
