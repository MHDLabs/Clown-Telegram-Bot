import { api } from 'sdk';
import { normalizeRichHtml } from './richText.js';

export function keyboard(rows = []) {
  return {
    inline_keyboard: rows
      .map((row) => row.filter((button) =>
        button && typeof button.text === 'string' &&
        typeof button.callback_data === 'string'
      ))
      .filter((row) => row.length > 0),
  };
}

function replyParameters(replyTo, chatId) {
  if (!replyTo) return undefined;
  return {
    message_id: replyTo,
    chat_id: chatId,
    allow_sending_without_reply: true,
  };
}

export async function sendRich(chatId, html, options = {}) {
  const params = {
    chat_id: chatId,
    rich_message: {
      html: normalizeRichHtml(html),
      is_rtl: options.locale === 'fa',
    },
  };
  const reply = replyParameters(options.replyTo, chatId);
  if (reply) params.reply_parameters = reply;
  if (options.replyMarkup) params.reply_markup = options.replyMarkup;
  if (options.messageThreadId) params.message_thread_id = options.messageThreadId;
  return api.sendRichMessage(params);
}

export async function editRich(chatId, messageId, html, options = {}) {
  const params = {
    chat_id: chatId,
    message_id: messageId,
    rich_message: {
      html: normalizeRichHtml(html),
      is_rtl: options.locale === 'fa',
    },
  };
  if (options.replyMarkup) params.reply_markup = options.replyMarkup;
  return api.editMessageText(params);
}

export async function sendText(chatId, text, options = {}) {
  const params = {
    chat_id: chatId,
    text: String(text ?? ''),
  };
  const reply = replyParameters(options.replyTo, chatId);
  if (reply) params.reply_parameters = reply;
  if (options.replyMarkup) params.reply_markup = options.replyMarkup;
  if (options.messageThreadId) params.message_thread_id = options.messageThreadId;
  return api.sendMessage(params);
}

export async function answerCallback(callbackId, text, showAlert = false) {
  const params = { callback_query_id: callbackId };
  if (text) params.text = String(text);
  if (showAlert) params.show_alert = true;
  return api.answerCallbackQuery(params);
}
