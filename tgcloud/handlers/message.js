import { db, kv } from 'sdk';
import { eq } from 'sdk/db';
import { userPreferences } from '../schema.js';
import { processUpdate } from '../lib/updates.js';
import { rememberMessage, migrateGroup, isGroup } from '../lib/groups.js';
import { localeForUser, commandFromText, t, triggerAction } from '../lib/text.js';
import { showHelp } from '../lib/help.js';
import { showLanguage } from '../lib/language.js';
import { handleAdminCommand } from '../lib/admin.js';
import { showGroupStats, showPersonalStats } from '../lib/stats.js';
import { vote, matchAndVoteMedia, sendConfiguredMedia } from '../lib/votes.js';
import { setCooldown, promptResetStats } from '../lib/groupSettings.js';
import { promptTrigger, listTriggers } from '../lib/triggers.js';
import { sendRich } from '../lib/replies.js';

async function localeFor(message) {
  if (!message.from) return 'fa';
  const preference = await db.select({ locale: userPreferences.locale })
    .from(userPreferences).where(eq(userPreferences.userId, String(message.from.id))).get();
  return localeForUser(preference?.locale, message.from.language_code);
}

async function reply(message, locale, key) {
  return sendRich(message.chat.id, t(locale, key), {
    locale,
    replyTo: message.message_id,
  });
}

async function handleMessage(message, updateId) {
  if (!message?.chat) return;
  await migrateGroup(message);
  // Migration service messages belong to the old/new chat transition, not normal activity.
  if (message.migrate_to_chat_id !== undefined || message.migrate_from_chat_id !== undefined) return;
  await rememberMessage(message);

  const locale = await localeFor(message);
  const username = await kv.get('bot_username');
  const command = commandFromText(message.text, username || undefined);

  if (command) {
    switch (command.name) {
      case 'start':
        if (message.chat.type !== 'private') return;
        return sendRich(message.chat.id, t(locale, 'start'), {
          locale,
          replyTo: message.message_id,
        });
      case 'help':
        return showHelp(message, locale);
      case 'language':
        if (message.chat.type !== 'private') return reply(message, locale, 'languagePrivateOnly');
        return showLanguage(message, locale);
      case 'admin':
        return handleAdminCommand(message, locale);
      case 'clown':
        if (!isGroup(message.chat)) return;
        return vote(message, updateId, 1, locale);
      case 'unclown':
        if (!isGroup(message.chat)) return;
        return vote(message, updateId, -1, locale);
      case 'stats':
      case 'state':
        return showGroupStats(message, locale, 0);
      case 'mystats':
        return showPersonalStats(message, locale);
      case 'clowngifs':
        if (!isGroup(message.chat)) return;
        return sendConfiguredMedia(message, 'gif', locale);
      case 'clownstickers':
        if (!isGroup(message.chat)) return;
        return sendConfiguredMedia(message, 'sticker', locale);
      case 'setcooldown':
        if (!isGroup(message.chat)) return reply(message, locale, 'groupOnly');
        return setCooldown(message, locale, command.args);
      case 'resetstats':
        if (!isGroup(message.chat)) return reply(message, locale, 'groupOnly');
        return promptResetStats(message, locale);
      case 'trigger':
        if (!isGroup(message.chat)) return reply(message, locale, 'groupOnly');
        return promptTrigger(message, locale);
      case 'triggers':
        if (!isGroup(message.chat)) return reply(message, locale, 'groupOnly');
        return listTriggers(message, locale);
      default:
        return;
    }
  }

  if (!isGroup(message.chat) || !message.from || message.from.is_bot) return;
  const action = triggerAction(message.text);
  if (action) return vote(message, updateId, action === 'clown' ? 1 : -1, locale);
  await matchAndVoteMedia(message, updateId, locale);
}

export default async function (message, ctx) {
  try {
    await processUpdate(ctx?.update?.update_id, () => handleMessage(message, ctx?.update?.update_id));
  } catch (error) {
    console.error('message_update_failed', error instanceof Error ? error.name : 'UnknownError');
    throw error;
  }
}
