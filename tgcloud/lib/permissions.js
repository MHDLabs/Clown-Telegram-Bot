import { api, kv } from 'sdk';

async function idList(key) {
  const values = await kv.get(key);
  return Array.isArray(values) ? values.map(String) : [];
}

export async function isGlobalAdmin(userId) {
  if (userId === undefined || userId === null) return false;
  const allowed = await idList('global_admin_ids');
  return allowed.includes(String(userId));
}

export async function isGroupAdmin(message) {
  const chat = message?.chat;
  const user = message?.from;
  if (!chat || !user || !['group', 'supergroup'].includes(chat.type)) return false;

  // Global admins are also authorized to manage groups.
  if (await isGlobalAdmin(user.id)) return true;

  try {
    const member = await api.getChatMember({
      chat_id: chat.id,
      user_id: user.id,
    });
    return member.status === 'creator' || member.status === 'administrator';
  } catch {
    return false;
  }
}
