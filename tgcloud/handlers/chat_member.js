import { processUpdate } from '../lib/updates.js';
import { rememberChatMember } from '../lib/groups.js';

export default async function (membership, ctx) {
  const updateId = ctx?.update?.update_id;
  try {
    await processUpdate(updateId, () => rememberChatMember(membership));
  } catch (error) {
    console.error('chat_member_update_failed', error instanceof Error ? error.name : 'UnknownError');
    throw error;
  }
}
