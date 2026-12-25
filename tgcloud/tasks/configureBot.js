import { api, kv } from 'sdk';
import { ensureTursoSchema, tursoPipeline } from '../lib/turso.js';

function parseIds(value, label) {
  const raw = String(value ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  if (raw.some((id) => !/^\d{1,20}$/.test(id))) {
    throw new Error(label + ' must contain only numeric Telegram user IDs.');
  }
  return [...new Set(raw)];
}

const groupCommands = [
  { command: 'help', description: 'Open the bot help guide' },
  { command: 'clown', description: 'Add a clown point to a replied member' },
  { command: 'unclown', description: 'Remove a clown point from a replied member' },
  { command: 'stats', description: 'View group statistics and leaderboard' },
  { command: 'mystats', description: 'View personal group statistics' },
  { command: 'clowngifs', description: 'Send this group’s clown GIFs' },
  { command: 'clownstickers', description: 'Send this group’s clown stickers' },
  { command: 'setcooldown', description: 'Set the vote cooldown' },
  { command: 'trigger', description: 'Configure a custom GIF or sticker' },
  { command: 'triggers', description: 'Manage custom GIFs and stickers' },
  { command: 'resetstats', description: 'Reset this group’s statistics period' },
];
const privateCommands = [
  { command: 'start', description: 'Start Clown Counter' },
  { command: 'help', description: 'Open the bot help guide' },
  { command: 'language', description: 'Choose Persian or English' },
  { command: 'admin', description: 'Global bot administration' },
];
const faGroupCommands = [
  { command: 'help', description: 'نمایش راهنمای ربات' },
  { command: 'clown', description: 'افزودن امتیاز با ریپلای' },
  { command: 'unclown', description: 'کاهش امتیاز با ریپلای' },
  { command: 'stats', description: 'نمایش آمار و رتبه‌بندی' },
  { command: 'mystats', description: 'نمایش آمار شخصی اعضا' },
  { command: 'clowngifs', description: 'ارسال گیف‌های دلقک گروه' },
  { command: 'clownstickers', description: 'ارسال استیکرهای دلقک گروه' },
  { command: 'setcooldown', description: 'تنظیم مهلت رأی گروه' },
  { command: 'trigger', description: 'تنظیم عملکرد گیف یا استیکر' },
  { command: 'triggers', description: 'مدیریت رسانه‌های سفارشی' },
  { command: 'resetstats', description: 'بازنشانی آمار گروه' },
];
const faPrivateCommands = [
  { command: 'start', description: 'شروع کار با دلقک‌شمار' },
  { command: 'help', description: 'نمایش راهنمای ربات' },
  { command: 'language', description: 'تغییر زبان پاسخ‌ها' },
  { command: 'admin', description: 'مدیریت سراسری ربات' },
];

export default async function (input = {}) {
  const globalAdminIds = parseIds(input.globalAdminIds, 'GLOBAL_ADMIN_IDS');
  const botAdminIds = parseIds(input.botAdminIds, 'BOT_ADMIN_IDS');
  if (!globalAdminIds.length) throw new Error('At least one GLOBAL_ADMIN_IDS entry is required.');

  const tursoUrl = String(input.tursoUrl ?? '').trim();
  const tursoToken = String(input.tursoToken ?? '');
  if (!tursoUrl || !tursoToken) throw new Error('Turso URL and auth token are required.');

  await ensureTursoSchema({ url: tursoUrl, token: tursoToken });
  if (typeof await kv.get('backup_encryption_key', { consistent: true }) !== 'string') {
    const existing = await tursoPipeline({ url: tursoUrl, token: tursoToken }, [{
      sql: 'SELECT COUNT(*) AS count FROM backup_snapshots',
    }]);
    const backupCount = Number(existing[0]?.rows?.[0]?.[0] ?? 0);
    if (backupCount > 0) {
      throw new Error(
        'Encrypted backups already exist, but the Telegram KV encryption key is missing. ' +
        'Refusing to generate a replacement key because it cannot decrypt existing backups.',
      );
    }

    const keyBytes = crypto.getRandomValues(new Uint8Array(32));
    let binary = '';
    for (const byte of keyBytes) binary += String.fromCharCode(byte);
    const generatedKey = btoa(binary);
    await kv.compareAndSwap('backup_encryption_key', null, generatedKey);
    if (typeof await kv.get('backup_encryption_key', { consistent: true }) !== 'string') {
      throw new Error('Could not initialize the backup encryption key.');
    }
  }

  const me = await api.getMe();

  await api.setMyCommands({ commands: privateCommands, scope: { type: 'all_private_chats' } });
  await api.setMyCommands({ commands: groupCommands, scope: { type: 'all_group_chats' } });
  await api.setMyCommands({ commands: groupCommands, scope: { type: 'all_chat_administrators' } });
  await api.setMyCommands({
    commands: faPrivateCommands,
    scope: { type: 'all_private_chats' },
    language_code: 'fa',
  });
  await api.setMyCommands({
    commands: faGroupCommands,
    scope: { type: 'all_group_chats' },
    language_code: 'fa',
  });
  await api.setMyCommands({
    commands: faGroupCommands,
    scope: { type: 'all_chat_administrators' },
    language_code: 'fa',
  });

  await kv.set('global_admin_ids', globalAdminIds);
  await kv.set('bot_admin_ids', botAdminIds);
  await kv.set('bot_id', String(me.id));
  await kv.set('bot_username', me.username ?? '');
  await kv.set('turso_database_url', tursoUrl);
  await kv.set('turso_auth_token', tursoToken);

  console.info('Telegram bot configuration stored. Privacy Mode must be configured separately in @BotFather.');
  return { botUsername: me.username, globalAdminCount: globalAdminIds.length };
}
