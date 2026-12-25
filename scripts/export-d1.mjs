import { writeFile } from 'node:fs/promises';

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.CLOUDFLARE_DATABASE_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
if (!accountId || !databaseId || !apiToken) {
  throw new Error('CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_DATABASE_ID and CLOUDFLARE_API_TOKEN are required.');
}

const base = 'https://api.cloudflare.com/client/v4/accounts/' +
  encodeURIComponent(accountId) + '/d1/database/' + encodeURIComponent(databaseId) + '/query';

async function query(sql) {
  const response = await fetch(base, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql }),
  });
  const payload = await response.json();
  if (!response.ok || payload.success !== true) {
    throw new Error('Cloudflare D1 export query failed with HTTP ' + response.status + '.');
  }
  const result = payload.result?.[0];
  if (!result || result.success !== true || !Array.isArray(result.results)) {
    throw new Error('Cloudflare D1 returned an invalid query result.');
  }
  return result.results;
}

const tables = [
  ['groups', 'id'],
  ['users', 'id'],
  ['user_preferences', 'user_id'],
  ['clown_votes', 'id'],
  ['clown_cooldown_attempts', 'group_id, voter_id'],
  ['webhook_updates', 'update_id'],
  ['bot_settings', 'key'],
];

const exported = {
  schema_version: 1,
  exported_at: new Date().toISOString(),
  tables: {},
};

for (const [table, order] of tables) {
  const countRows = await query('SELECT COUNT(*) AS count FROM ' + table);
  const total = Number(countRows[0]?.count ?? 0);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error('D1 returned an invalid row count for ' + table + '.');
  }

  const rows = [];
  for (let offset = 0; offset < total; offset += 250) {
    const page = await query(
      'SELECT * FROM ' + table + ' ORDER BY ' + order + ' LIMIT 250 OFFSET ' + offset,
    );
    rows.push(...page);
  }
  if (rows.length !== total) {
    throw new Error('D1 export row count mismatch for table ' + table + '.');
  }

  exported.tables[table] = rows;
  console.info('Exported ' + table + ': ' + total + ' rows');
}

const output = process.env.D1_EXPORT_PATH ?? 'legacy-export.json';
await writeFile(output, JSON.stringify(exported));
console.info('D1 export completed. The export file was not printed or uploaded.');
