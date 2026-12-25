import { processUpdate } from '../lib/updates.js';
import { rememberBotMembership } from '../lib/groups.js';

export default async function (membership, ctx) {
  const updateId = ctx?.update?.update_id;
  try {
    await processUpdate(updateId, () => rememberBotMembership(membership));
  } catch (error) {
    console.error('my_chat_member_update_failed', error instanceof Error ? error.name : 'UnknownError');
    throw error;
  }
}
