import { db } from 'sdk';

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const PROCESSING_LEASE_MS = 120_000;

export async function processUpdate(updateId, operation) {
  if (!Number.isSafeInteger(updateId) || updateId < 0) {
    throw new Error('Telegram update ID is missing or invalid.');
  }

  const now = Date.now();
  const claim = await db.run(
    "INSERT INTO webhook_updates (update_id, status, updated_at) VALUES (:id, 'processing', :now) " +
    "ON CONFLICT(update_id) DO UPDATE SET status = 'processing', updated_at = excluded.updated_at " +
    "WHERE webhook_updates.status = 'processing' AND webhook_updates.updated_at <= :lease",
    { ':id': updateId, ':now': now, ':lease': now - PROCESSING_LEASE_MS },
  );

  if (claim.rowsAffected === 0) {
    const previous = await db.get(
      'SELECT status FROM webhook_updates WHERE update_id = :id',
      { ':id': updateId },
    );
    if (previous?.status === 'processed') return false;
    throw new Error('Telegram update is already processing.');
  }

  try {
    await operation();
    await db.run(
      "UPDATE webhook_updates SET status = 'processed', updated_at = :now WHERE update_id = :id",
      { ':now': Date.now(), ':id': updateId },
    );
    if (updateId % 500 === 0) {
      await db.run(
        'DELETE FROM webhook_updates WHERE updated_at < :cutoff',
        { ':cutoff': Date.now() - RETENTION_MS },
      );
    }
    return true;
  } catch (error) {
    await db.run('DELETE FROM webhook_updates WHERE update_id = :id', { ':id': updateId });
    throw error;
  }
}
