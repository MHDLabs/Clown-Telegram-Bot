import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { userPreferences } from '../schema.js';
import { processUpdate } from '../lib/updates.js';
import { localeForUser } from '../lib/text.js';
import { answerCallback, keyboard, editRich, sendRich } from '../lib/replies.js';
import { handleHelpCallback } from '../lib/help.js';
import { handleLanguageCallback } from '../lib/language.js';
import { handleStatsPage } from '../lib/stats.js';
import { handleResetStats } from '../lib/groupSettings.js';
import { handleAdminCallback } from '../lib/admin.js';
import { handleTriggerCallback, cleanTriggerListOnClose } from '../lib/triggers.js';

async function localeFor(callback) {
  const preference = await db.select({ locale: userPreferences.locale })
    .from(userPreferences).where(eq(userPreferences.userId, String(callback.from.id))).get();
  return localeForUser(preference?.locale, callback.from.language_code);
}

async function closePanel(callback, locale) {
  const message = callback.message;
  await answerCallback(callback.id);
  if (!message) return;
  if (['group', 'supergroup'].includes(message.chat.type)) {
    await cleanTriggerListOnClose(message);
  }
  try {
    await api.deleteMessage({ chat_id: message.chat.id, message_id: message.message_id });
  } catch {
    return editRich(message.chat.id, message.message_id, t(locale, 'close'), {
      locale,
      replyMarkup: keyboard([]),
    });
  }
}

export default async function (callback, ctx) {
  try {
    await processUpdate(ctx?.update?.update_id, async () => {
      if (!callback?.from) return;
      const locale = await localeFor(callback);
      const data = String(callback.data ?? '');

      if (data === 'language:fa' || data === 'language:en') {
        return handleLanguageCallback(callback);
      }
      if (data.startsWith('help:')) {
        const handled = await handleHelpCallback(callback, locale);
        if (handled) return;
      }
      if (data.startsWith('stats:page:')) {
        return handleStatsPage(callback, locale);
      }
      if (data.startsWith('resetstats:')) {
        return handleResetStats(callback, locale);
      }
      if (data.startsWith('admin:')) {
        return handleAdminCallback(callback, locale);
      }
      if (data.startsWith('trigger:')) {
        const handled = await handleTriggerCallback(callback, locale);
        if (handled) return;
      }
      if (data === 'panel:close' || data === 'panel:close:admin') {
        return closePanel(callback, locale);
      }
      return answerCallback(callback.id);
    });
  } catch (error) {
    console.error('callback_update_failed', error instanceof Error ? error.name : 'UnknownError');
    throw error;
  }
}
