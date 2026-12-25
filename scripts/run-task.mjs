import { spawnSync } from 'node:child_process';

const task = process.argv[2];
const secrets = [
  process.env.TGCLOUD_TOKEN,
  process.env.TURSO_AUTH_TOKEN,
  process.env.TURSO_DATABASE_URL,
  process.env.GLOBAL_ADMIN_IDS,
  process.env.BOT_ADMIN_IDS,
].filter(Boolean);

const inputs = {
  configureBot: {
    globalAdminIds: process.env.GLOBAL_ADMIN_IDS ?? '',
    botAdminIds: process.env.BOT_ADMIN_IDS ?? '',
    tursoUrl: process.env.TURSO_DATABASE_URL ?? '',
    tursoToken: process.env.TURSO_AUTH_TOKEN ?? '',
  },
  backupDatabase: {
    commitSha: process.env.GITHUB_SHA ?? 'manual',
  },
  restoreDatabase: {
    backupId: process.env.BACKUP_ID ?? '',
    confirm: process.env.RESTORE_CONFIRM ?? '',
  },
};

if (!Object.hasOwn(inputs, task)) throw new Error('Unsupported task: ' + String(task));
if (!process.env.TGCLOUD_TOKEN) throw new Error('Missing required environment variable: TGCLOUD_TOKEN.');

if (task === 'configureBot') {
  for (const key of ['TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN', 'GLOBAL_ADMIN_IDS']) {
    if (!process.env[key]) throw new Error('Missing required environment variable: ' + key + '.');
  }
}

if (task === 'restoreDatabase') {
  if (!process.env.BACKUP_ID || !process.env.RESTORE_CONFIRM) {
    throw new Error('BACKUP_ID and RESTORE_CONFIRM are required for restore.');
  }
}

const args = ['--no-install', 'tgcloud', 'run', 'tasks/' + task, JSON.stringify(inputs[task])];
const result = spawnSync('npx', args, {
  encoding: 'utf8',
  env: process.env,
  maxBuffer: 8 * 1024 * 1024,
});

const redact = (value) => secrets.reduce((output, secret) => output.replaceAll(secret, '[REDACTED]'), value ?? '');
if (result.stdout) process.stdout.write(redact(result.stdout));
if (result.stderr) process.stderr.write(redact(result.stderr));
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
