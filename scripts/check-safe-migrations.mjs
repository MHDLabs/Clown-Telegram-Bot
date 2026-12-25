import { spawnSync } from 'node:child_process';

const result = spawnSync('npx', ['--no-install', 'tgcloud', 'migrate', '--dry-run'], {
  encoding: 'utf8',
  env: process.env,
  maxBuffer: 8 * 1024 * 1024,
});

const output = (result.stdout ?? '') + '\n' + (result.stderr ?? '');
process.stdout.write(output);
if (result.error) throw result.error;
if (result.status !== 0) throw new Error('Could not inspect pending Telegram database migrations.');

const risky = output.split(/\r?\n/).filter((line) => {
  if (!/\b(warning|manual|undocumented)\b/i.test(line)) return false;
  if (/\b(no|0)\s+(warnings?|manual|undocumented)\b/i.test(line)) return false;
  if (/\b(warnings?|manual|undocumented)\s*[:=]\s*0\b/i.test(line)) return false;
  return true;
});

if (risky.length) {
  throw new Error(
    'Non-safe or undocumented database changes remain. Deployment is blocked:\n' +
    risky.join('\n'),
  );
}
