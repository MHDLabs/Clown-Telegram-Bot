import { db } from 'sdk';
import { eq } from 'sdk/db';
import { userPreferences } from '../schema.js';
import { answerCallback, editRich, keyboard, sendRich } from './replies.js';
import { t } from './text.js';

function languageKeyboard(locale) {
  return keyboard([
    [
      { text: 'فارسی', callback_data: 'language:fa' },
      { text: 'English', callback_data: 'language:en' },
    ],
    [{ text: t(locale, 'close'), callback_data: 'panel:close' }],
  ]);
}

export async function showLanguage(message, locale) {
  return sendRich(message.chat.id, t(locale, 'languagePrompt'), {
    locale,
    replyTo: message.message_id,
    replyMarkup: languageKeyboard(locale),
  });
}

export async function handleLanguageCallback(callback) {
  const match = /^language:(fa|en)$/.exec(String(callback.data ?? ''));
  if (!match || !callback.from || !callback.message) return false;
  const locale = match[1];
  await db.insert(userPreferences).values({
    userId: String(callback.from.id),
    locale,
  }).onConflictDoUpdate({
    target: userPreferences.userId,
    set: { locale },
  }).run();

  await answerCallback(callback.id);
  return editRich(callback.message.chat.id, callback.message.message_id, t(locale, 'languageSaved'), {
    locale,
    replyMarkup: keyboard([]),
  });
}
