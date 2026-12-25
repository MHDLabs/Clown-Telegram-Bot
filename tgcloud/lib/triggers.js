import { api, cache, db } from 'sdk';
import { eq } from 'sdk/db';
import { groups, botSettings } from '../schema.js';
import { isGroupAdmin } from './permissions.js';
import { getLegacyMediaId, matchesStoredMediaId, isLegacyMediaId } from './fileId.js';
import { answerCallback, editRich, keyboard, sendRich } from './replies.js';
import { t } from './text.js';

const MAX_PER_KIND = 3;
const BUCKETS = ['gifIds', 'stickerIds', 'unclownGifIds', 'unclownStickerIds'];

function mediaFromMessage(message) {
  if (message?.animation?.file_id) return { fileId: message.animation.file_id, kind: 'animation' };
  if (message?.sticker?.file_id) return { fileId: message.sticker.file_id, kind: 'sticker' };
  return null;
}

function bucketFor(kind, action) {
  if (kind === 'animation') return action === 'clown' ? 'gifIds' : 'unclownGifIds';
  return action === 'clown' ? 'stickerIds' : 'unclownStickerIds';
}

function valuesFor(group, bucket) {
  return Array.isArray(group?.[bucket]) ? group[bucket] : [];
}

function hasMatch(values, fileId, legacyId) {
  return values.some((storedId) => matchesStoredMediaId(storedId, fileId, legacyId));
}

function replaceMatch(values, fileId, legacyId) {
  const matches = (storedId) => matchesStoredMediaId(storedId, fileId, legacyId);
  if (!values.some(matches)) return [...values, fileId];
  return [...values.filter((storedId) => !matches(storedId)), fileId];
}

function promptKeyboard(locale, action) {
  const buttons = [];
  if (action !== 'clown') buttons.push({ text: t(locale, 'clown'), callback_data: 'trigger:set:clown' });
  if (action !== 'unclown') buttons.push({ text: t(locale, 'unclown'), callback_data: 'trigger:set:unclown' });
  if (action) buttons.push({ text: t(locale, 'remove'), callback_data: 'trigger:remove' });
  return keyboard([
    buttons,
    [{ text: t(locale, 'close'), callback_data: 'panel:close:admin' }],
  ]);
}

async function loadGroup(chatId) {
  return db.select().from(groups).where(eq(groups.id, String(chatId))).get();
}

async function withMediaLock(chatId, operation) {
  const key = 'trigger-lock:' + chatId;
  const token = crypto.randomUUID();
  if (!await cache.add(key, token, { ttl: 30 })) {
    throw new Error('Custom media settings are busy. Please retry.');
  }
  try {
    return await operation();
  } finally {
    const released = await cache.compareAndSwap(key, token, 'released', { ttl: 1 });
    if (released.ok) await cache.delete(key);
  }
}

async function saveGroupMedia(chatId, chat, patch) {
  const current = await loadGroup(chatId);
  const values = {
    id: String(chatId),
    name: chat?.title ?? current?.name ?? null,
    type: chat?.type ?? current?.type ?? 'supergroup',
    status: 'active',
    lastActiveAt: Date.now(),
    gifIds: current?.gifIds ?? [],
    stickerIds: current?.stickerIds ?? [],
    unclownGifIds: current?.unclownGifIds ?? [],
    unclownStickerIds: current?.unclownStickerIds ?? [],
    ...patch,
  };
  await db.insert(groups).values(values).onConflictDoUpdate({
    target: groups.id,
    set: {
      name: values.name,
      type: values.type,
      status: values.status,
      lastActiveAt: values.lastActiveAt,
      gifIds: values.gifIds,
      stickerIds: values.stickerIds,
      unclownGifIds: values.unclownGifIds,
      unclownStickerIds: values.unclownStickerIds,
    },
  }).run();
}

export async function promptTrigger(message, locale) {
  if (!await isGroupAdmin(message)) {
    return sendRich(message.chat.id, t(locale, 'adminOnly'), { locale, replyTo: message.message_id });
  }
  const target = message.reply_to_message;
  const media = mediaFromMessage(target);
  if (!target || !media) {
    return sendRich(message.chat.id, t(locale, 'triggerUsage', { max: MAX_PER_KIND }), {
      locale, replyTo: message.message_id,
    });
  }
  const group = await loadGroup(message.chat.id);
  const legacyId = getLegacyMediaId(media.fileId);
  const clownIds = valuesFor(group, bucketFor(media.kind, 'clown'));
  const unclownIds = valuesFor(group, bucketFor(media.kind, 'unclown'));
  const action = hasMatch(clownIds, media.fileId, legacyId) ? 'clown' :
    hasMatch(unclownIds, media.fileId, legacyId) ? 'unclown' : null;
  return sendRich(message.chat.id, t(locale, 'triggerPrompt'), {
    locale,
    replyTo: target.message_id,
    replyMarkup: promptKeyboard(locale, action),
  });
}

async function mediaDeleteKey(fileId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileId));
  return [...new Uint8Array(digest).slice(0, 12)]
    .map((value) => value.toString(16).padStart(2, '0')).join('');
}

function listEntries(group) {
  const entries = [];
  for (const bucket of BUCKETS) {
    const kind = bucket.toLowerCase().includes('sticker') ? 'sticker' : 'animation';
    const action = bucket.startsWith('unclown') ? 'unclown' : 'clown';
    for (const fileId of valuesFor(group, bucket)) {
      if (typeof fileId === 'string' && fileId) entries.push({ bucket, kind, action, fileId });
    }
  }
  return entries;
}

function trackingKey(chatId) {
  return 'trigger-list:' + chatId;
}

async function readTrackedPreviewIds(chatId) {
  const row = await db.select({ value: botSettings.value })
    .from(botSettings).where(eq(botSettings.key, trackingKey(chatId))).get();
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed.filter((id) => Number.isSafeInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
}

async function writeTrackedPreviewIds(chatId, ids) {
  const key = trackingKey(chatId);
  if (!ids.length) {
    await db.delete(botSettings).where(eq(botSettings.key, key)).run();
    return;
  }
  const value = JSON.stringify(ids);
  await db.insert(botSettings).values({ key, value })
    .onConflictDoUpdate({ target: botSettings.key, set: { value } }).run();
}

async function appendTrackedPreviewId(chatId, messageId) {
  await withMediaLock(chatId, async () => {
    const ids = await readTrackedPreviewIds(chatId);
    ids.push(messageId);
    await writeTrackedPreviewIds(chatId, ids);
  });
}

async function removePreviewMessage(chatId, messageId) {
  try {
    await api.deleteMessage({ chat_id: chatId, message_id: messageId });
  } catch {
    try {
      await api.editMessageReplyMarkup({
        chat_id: chatId, message_id: messageId, reply_markup: keyboard([]),
      });
    } catch {
      // The preview may already have been deleted.
    }
  }
}

async function cleanTrackedTriggerMessages(chatId, keepId = null) {
  const ids = await withMediaLock(chatId, async () => {
    const existing = await readTrackedPreviewIds(chatId);
    await writeTrackedPreviewIds(chatId, []);
    return existing.filter((id) => id !== keepId);
  });
  for (const messageId of ids) await removePreviewMessage(chatId, messageId);
}

async function sendTriggerPreview(chatId, entry, locale, markup) {
  if (!isLegacyMediaId(entry.fileId)) {
    try {
      if (entry.kind === 'animation') {
        return await api.sendAnimation({ chat_id: chatId, animation: entry.fileId, reply_markup: markup });
      }
      return await api.sendSticker({ chat_id: chatId, sticker: entry.fileId, reply_markup: markup });
    } catch {
      // An expired file_id should not prevent the remaining saved media from being managed.
    }
  }
  return sendRich(chatId, t(locale, 'triggerPreviewFailed'), { locale, replyMarkup: markup });
}

export async function listTriggers(message, locale) {
  if (!await isGroupAdmin(message)) {
    return sendRich(message.chat.id, t(locale, 'adminOnly'), { locale, replyTo: message.message_id });
  }
  await cleanTrackedTriggerMessages(message.chat.id);
  const group = await loadGroup(message.chat.id);
  const entries = listEntries(group);
  if (!entries.length) {
    return sendRich(message.chat.id, t(locale, 'triggerEmpty'), { locale, replyTo: message.message_id });
  }

  for (const entry of entries) {
    const key = await mediaDeleteKey(entry.fileId);
    const callback = 'trigger:delete:' + entry.bucket + ':' + key;
    const markup = keyboard([[
      { text: t(locale, 'remove'), callback_data: callback },
      { text: t(locale, 'close'), callback_data: 'panel:close:admin' },
    ]]);
    const preview = await sendTriggerPreview(message.chat.id, entry, locale, markup);
    await appendTrackedPreviewId(message.chat.id, preview.message_id);
  }

  const summary = await sendRich(message.chat.id, t(locale, 'triggerSummary', { count: entries.length }), {
    locale,
    replyMarkup: keyboard([
      [{ text: t(locale, 'remove'), callback_data: 'trigger:clear' }],
      [{ text: t(locale, 'close'), callback_data: 'panel:close:admin' }],
    ]),
  });
  await appendTrackedPreviewId(message.chat.id, summary.message_id);
  return summary;
}

async function canManageCallback(callback, locale) {
  const message = callback.message;
  if (!message || !['group', 'supergroup'].includes(message.chat.type)) return false;
  const allowed = await isGroupAdmin({
    chat: message.chat,
    from: callback.from,
    sender_chat: message.sender_chat,
  });
  if (!allowed) {
    await answerCallback(callback.id, t(locale, 'triggerNotAdmin'), true);
    return false;
  }
  return true;
}

async function closePrompt(message) {
  try {
    await api.deleteMessage({ chat_id: message.chat.id, message_id: message.message_id });
  } catch {
    try {
      await api.editMessageReplyMarkup({
        chat_id: message.chat.id,
        message_id: message.message_id,
        reply_markup: keyboard([]),
      });
    } catch {
      // The old selector is already gone.
    }
  }
}

export async function handleTriggerCallback(callback, locale) {
  if (!callback.message || !String(callback.data ?? '').startsWith('trigger:')) return false;
  if (!await canManageCallback(callback, locale)) return true;

  const data = String(callback.data);
  if (data === 'trigger:clear') {
    await answerCallback(callback.id);
    await editRich(callback.message.chat.id, callback.message.message_id, t(locale, 'triggerClearConfirm'), {
      locale,
      replyMarkup: keyboard([[
        { text: t(locale, 'yes'), callback_data: 'trigger:clear:yes' },
        { text: t(locale, 'no'), callback_data: 'trigger:clear:no' },
      ], [{ text: t(locale, 'close'), callback_data: 'panel:close:admin' }]]),
    });
    return true;
  }

  if (data === 'trigger:clear:no') {
    await answerCallback(callback.id);
    await editRich(callback.message.chat.id, callback.message.message_id, t(locale, 'triggerClearCancelled'), {
      locale, replyMarkup: keyboard([]),
    });
    return true;
  }

  if (data === 'trigger:clear:yes') {
    const chatId = callback.message.chat.id;
    const summaryId = callback.message.message_id;
    const ids = await withMediaLock(chatId, async () => {
      const currentIds = await readTrackedPreviewIds(chatId);
      await saveGroupMedia(chatId, callback.message.chat, {
        gifIds: [], stickerIds: [], unclownGifIds: [], unclownStickerIds: [],
      });
      await writeTrackedPreviewIds(chatId, []);
      return currentIds;
    });
    for (const messageId of ids) {
      if (messageId !== summaryId) await removePreviewMessage(chatId, messageId);
    }
    await answerCallback(callback.id, t(locale, 'triggerCleared'));
    await editRich(chatId, summaryId, t(locale, 'triggerCleared'), {
      locale, replyMarkup: keyboard([]),
    });
    return true;
  }

  const deleteMatch = /^trigger:delete:(gifIds|stickerIds|unclownGifIds|unclownStickerIds):([0-9a-f]{24})$/.exec(data);
  if (deleteMatch) {
    const bucket = deleteMatch[1];
    const hash = deleteMatch[2];
    const removed = await withMediaLock(callback.message.chat.id, async () => {
      const group = await loadGroup(callback.message.chat.id);
      const current = valuesFor(group, bucket);
      const next = [];
      for (const fileId of current) {
        const key = await mediaDeleteKey(fileId);
        if (key !== hash) next.push(fileId);
      }
      if (next.length === current.length) return false;
      await saveGroupMedia(callback.message.chat.id, callback.message.chat, { [bucket]: next });
      const ids = await readTrackedPreviewIds(callback.message.chat.id);
      await writeTrackedPreviewIds(callback.message.chat.id, ids.filter((id) => id !== callback.message.message_id));
      return true;
    });
    if (!removed) {
      await answerCallback(callback.id, t(locale, 'triggerGone'), true);
      return true;
    }
    await answerCallback(callback.id, t(locale, 'triggerRemoved'));
    await removePreviewMessage(callback.message.chat.id, callback.message.message_id);
    return true;
  }

  if (data === 'trigger:set:clown' || data === 'trigger:set:unclown' || data === 'trigger:remove') {
    const target = callback.message.reply_to_message;
    const media = mediaFromMessage(target);
    if (!media) {
      await answerCallback(callback.id, t(locale, 'triggerGone'), true);
      return true;
    }
    const action = data === 'trigger:set:clown' ? 'clown' :
      data === 'trigger:set:unclown' ? 'unclown' : null;
    const legacyId = getLegacyMediaId(media.fileId);
    const saved = await withMediaLock(callback.message.chat.id, async () => {
      const group = await loadGroup(callback.message.chat.id);
      const clownBucket = bucketFor(media.kind, 'clown');
      const unclownBucket = bucketFor(media.kind, 'unclown');
      const clown = valuesFor(group, clownBucket);
      const unclown = valuesFor(group, unclownBucket);
      const matches = (id) => matchesStoredMediaId(id, media.fileId, legacyId);
      const alreadyExists = action === 'clown' ? hasMatch(clown, media.fileId, legacyId) :
        action === 'unclown' ? hasMatch(unclown, media.fileId, legacyId) : false;
      const destination = action === 'clown' ? clown : unclown;
      if (action && !alreadyExists && destination.length >= MAX_PER_KIND) return false;
      const nextClown = action === 'clown'
        ? replaceMatch(clown, media.fileId, legacyId)
        : clown.filter((id) => !matches(id));
      const nextUnclown = action === 'unclown'
        ? replaceMatch(unclown, media.fileId, legacyId)
        : unclown.filter((id) => !matches(id));
      await saveGroupMedia(callback.message.chat.id, callback.message.chat, {
        [clownBucket]: nextClown,
        [unclownBucket]: nextUnclown,
      });
      return true;
    });
    if (!saved) {
      await answerCallback(callback.id, t(locale, 'triggerLimit', { max: MAX_PER_KIND }), true);
      return true;
    }
    await answerCallback(callback.id, t(locale, action ? 'triggerSaved' : 'triggerRemoved'));
    await closePrompt(callback.message);
    await sendRich(callback.message.chat.id, t(locale, 'triggerPrompt'), {
      locale,
      replyTo: target.message_id,
      replyMarkup: promptKeyboard(locale, action),
    });
    return true;
  }
  return false;
}

export async function cleanTriggerListOnClose(message) {
  if (!message?.chat) return;
  await cleanTrackedTriggerMessages(message.chat.id, message.message_id);
}
