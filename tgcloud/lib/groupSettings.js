import { db } from 'sdk';
import { eq } from 'sdk/db';
import { groups } from '../schema.js';
import { normalizeDigits, parseCooldown, t } from './text.js';
import { isGroupAdmin } from './permissions.js';
import { answerCallback, keyboard, sendRich, editRich } from './replies.js';

export async function setCooldown(message, locale, args) {
  if (!await isGroupAdmin(message)) {
    return sendRich(message.chat.id, t(locale, 'adminOnly'), { locale, replyTo: message.message_id });
  }
  if (!args) {
    return sendRich(message.chat.id, t(locale, 'cooldownUsage'), { locale, replyTo: message.message_id });
  }
  const minutes = parseCooldown(normalizeDigits(args));
  if (minutes === null) {
    const normalized = normalizeDigits(String(args).trim());
    const key = /^\d+$/.test(normalized) ? 'cooldownRange' : 'cooldownInvalid';
    return sendRich(message.chat.id, t(locale, key), { locale, replyTo: message.message_id });
  }
  const now = Date.now();
  const cooldown = minutes * 60 * 1000;
  await db.insert(groups).values({
    id: String(message.chat.id),
    name: message.chat.title ?? null,
    type: message.chat.type,
    status: 'active',
    lastActiveAt: now,
    cooldown,
  }).onConflictDoUpdate({
    target: groups.id,
    set: {
      name: message.chat.title ?? null,
      type: message.chat.type,
      status: 'active',
      lastActiveAt: now,
      cooldown,
    },
  }).run();
  return sendRich(message.chat.id, t(locale, 'cooldownSaved', { minutes }), {
    locale,
    replyTo: message.message_id,
  });
}

export async function promptResetStats(message, locale) {
  if (!await isGroupAdmin(message)) {
    return sendRich(message.chat.id, t(locale, 'adminOnly'), { locale, replyTo: message.message_id });
  }
  return sendRich(message.chat.id, t(locale, 'resetConfirm'), {
    locale,
    replyTo: message.message_id,
    replyMarkup: keyboard([[
      { text: t(locale, 'yes'), callback_data: 'resetstats:yes' },
      { text: t(locale, 'no'), callback_data: 'resetstats:no' },
    ], [{ text: t(locale, 'close'), callback_data: 'panel:close:admin' }]]),
  });
}

export async function handleResetStats(callback, locale) {
  const message = callback.message;
  if (!message || !['group', 'supergroup'].includes(message.chat.type)) {
    await answerCallback(callback.id);
    return;
  }
  if (!await isGroupAdmin({
    chat: message.chat,
    from: callback.from,
    sender_chat: message.sender_chat,
  })) {
    return answerCallback(callback.id, t(locale, 'adminOnly'), true);
  }
  if (callback.data === 'resetstats:yes') {
    const now = Date.now();
    await db.insert(groups).values({
      id: String(message.chat.id),
      name: message.chat.title ?? null,
      type: message.chat.type,
      status: 'active',
      lastActiveAt: now,
      resetAt: now,
    }).onConflictDoUpdate({
      target: groups.id,
      set: {
        name: message.chat.title ?? null,
        type: message.chat.type,
        status: 'active',
        lastActiveAt: now,
        resetAt: now,
      },
    }).run();
    await answerCallback(callback.id);
    return editRich(message.chat.id, message.message_id, t(locale, 'resetDone'), {
      locale,
      replyMarkup: keyboard([]),
    });
  }
  await answerCallback(callback.id);
  return editRich(message.chat.id, message.message_id, t(locale, 'resetCancelled'), {
    locale,
    replyMarkup: keyboard([]),
  });
}
