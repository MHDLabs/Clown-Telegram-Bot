import { createBackup } from '../lib/backup.js';

export default async function (input = {}) {
  return createBackup(input.commitSha ?? 'manual');
}
