import { sendRich, keyboard, editRich, answerCallback } from './replies.js';
import { t } from './text.js';

const PAGES = ['home', 'voting', 'group', 'personal', 'admin', 'account'];

const PAGE_KEYS = {
  home: ['helpIntro', 'helpHomeVoting', 'helpHomeGroupStats', 'helpHomePersonalStats', 'helpHomeSettings'],
  voting: ['helpVoteAdd', 'helpVoteRemove', 'helpVoteLimits', 'helpVoteCooldown', 'helpTextTriggers', 'helpVoteFooter'],
  group: ['helpStats', 'helpGroupFooter'],
  personal: ['helpPersonalSelf', 'helpPersonalReply', 'helpPersonalPeriod'],
  admin: ['helpAdminIntro', 'helpSetCooldown', 'helpResetStats', 'helpCustomMedia'],
  account: ['helpLanguage', 'helpPrivacy'],
};

const PAGE_TITLES = {
  home: 'helpHomeHeading',
  voting: 'helpVotingHeading',
  group: 'helpGroupHeading',
  personal: 'helpPersonalHeading',
  admin: 'helpAdminHeading',
  account: 'helpAccountHeading',
};

function pageKeyboard(locale) {
  const labels = [
    ['home', 'helpButtonHome'],
    ['voting', 'helpButtonVoting'],
    ['group', 'helpButtonGroupStats'],
    ['personal', 'helpButtonPersonalStats'],
    ['admin', 'helpButtonAdmin'],
    ['account', 'helpButtonAccount'],
  ];
  const rows = [];
  for (let index = 0; index < labels.length; index += 2) {
    rows.push(labels.slice(index, index + 2).map(([page, key]) => ({
      text: t(locale, key),
      callback_data: 'help:' + page,
    })));
  }
  rows.push([{ text: t(locale, 'close'), callback_data: 'panel:close' }]);
  return keyboard(rows);
}

function pageHtml(locale, page) {
  const paragraphs = (PAGE_KEYS[page] ?? PAGE_KEYS.home)
    .map((key) => '<p>' + t(locale, key) + '</p>')
    .join('');
  return '<h2>' + t(locale, 'helpTitle') + '</h2>' +
    '<h3>' + t(locale, PAGE_TITLES[page]) + '</h3>' +
    paragraphs;
}

export async function showHelp(message, locale) {
  return sendRich(message.chat.id, pageHtml(locale, 'home'), {
    locale,
    replyTo: message.message_id,
    replyMarkup: pageKeyboard(locale),
  });
}

export async function handleHelpCallback(callback, locale) {
  const message = callback.message;
  const match = /^help:(home|voting|group|personal|admin|account)$/.exec(String(callback.data ?? ''));
  if (!message || !match || !PAGES.includes(match[1])) return false;
  await answerCallback(callback.id);
  return editRich(message.chat.id, message.message_id, pageHtml(locale, match[1]), {
    locale,
    replyMarkup: pageKeyboard(locale),
  });
}
