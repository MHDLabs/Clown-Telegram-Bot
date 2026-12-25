import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const path = process.env.D1_EXPORT_PATH ?? 'legacy-export.json';
const source = JSON.parse(await readFile(path, 'utf8'));
if (source?.schema_version !== 1 || !source.tables || typeof source.tables !== 'object') {
  throw new Error('Legacy D1 export has an unsupported format.');
}
if (!process.env.TGCLOUD_TOKEN) throw new Error('TGCLOUD_TOKEN is required.');

const secrets = [process.env.TGCLOUD_TOKEN].filter(Boolean);
const tables = [
  'groups',
  'users',
  'user_preferences',
  'clown_votes',
  'clown_cooldown_attempts',
  'webhook_updates',
  'bot_settings',
];

const refresh = process.argv.includes('--refresh');

function runTask(input) {
  const result = spawnSync('npx', [
    '--no-install',
    'tgcloud',
    'run',
    'tasks/importLegacy',
    JSON.stringify(refresh ? { ...input, refresh: true } : input),
  ], {
    encoding: 'utf8',
    env: process.env,
    maxBuffer: 8 * 1024 * 1024,
  });
  const redact = (value) => secrets.reduce((output, secret) => output.replaceAll(secret, '[REDACTED]'), value ?? '');
  if (result.stdout) process.stdout.write(redact(result.stdout));
  if (result.stderr) process.stderr.write(redact(result.stderr));
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Legacy import task failed.');
}

runTask({ action: 'begin' });

for (const table of tables) {
  const rows = source.tables[table];
  if (!Array.isArray(rows)) throw new Error('Missing D1 export table: ' + table);
  for (let offset = 0; offset < rows.length; offset += 40) {
    runTask({ table, rows: rows.slice(offset, offset + 40) });
  }
  console.info('Imported ' + table + ': ' + rows.length + ' rows');
}

if (!process.argv.includes('--no-finalize')) {
  const expectedCounts = Object.fromEntries(
    tables.map((table) => [table, source.tables[table].length]),
  );
  runTask({ action: 'finalize', expectedCounts });
  console.info('Legacy D1 data import completed and table counts were checked.');
} else {
  console.info('Legacy D1 import batch completed; finalization was deferred.');
}
