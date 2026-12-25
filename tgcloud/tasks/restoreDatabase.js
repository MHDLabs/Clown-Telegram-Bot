import { restoreBackup } from '../lib/backup.js';

export default async function (input = {}) {
  if (input.confirm !== 'RESTORE_BACKUP') {
    throw new Error('Restore requires confirm: RESTORE_BACKUP.');
  }
  const backupId = String(input.backupId ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(backupId)) {
    throw new Error('A valid backup ID is required.');
  }
  return restoreBackup(backupId);
}
