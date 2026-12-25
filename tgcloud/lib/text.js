const MESSAGES = {
  fa: {
    start: '🤡 به دلقک‌شمار خوش اومدی! برای دیدن امکانات از /help استفاده کن.',
    helpTitle: '🤡 راهنمای دلقک‌شمار',
    helpIntro: 'برای دیدن راهنمای هر بخش، از دکمه‌های زیر استفاده کن.',
    helpHomeHeading: 'امکانات ربات',
    helpHomeVoting: 'با ریپلای روی پیام یک عضو، دستور /clown یا /unclown را بفرست.',
    helpHomeGroupStats: 'با /stats آمار و رتبه‌بندی همین گروه را ببین.',
    helpHomePersonalStats: 'با /mystats امتیاز خودت یا کاربر ریپلای‌شده را ببین.',
    helpHomeSettings: 'مدیران گروه می‌توانند Cooldown، دورهٔ آمار و رسانه‌های سفارشی را مدیریت کنند.',
    helpButtonHome: '🏠 راهنما',
    helpButtonVoting: '🤡 رأی‌دادن',
    helpButtonGroupStats: '📊 آمار گروه',
    helpButtonPersonalStats: '👤 آمار شخصی',
    helpButtonAdmin: '⚙️ تنظیمات',
    helpButtonAccount: '🔒 بیشتر',
    helpVotingHeading: 'رأی‌دادن در گروه',
    helpVoteAdd: 'برای افزودن امتیاز، روی پیام عضو ریپلای کن و /clown یا 🤡 بفرست.',
    helpVoteRemove: 'برای کم‌کردن امتیاز، روی پیام عضو ریپلای کن و /unclown یا 😇 بفرست.',
    helpVoteLimits: 'رأی به خودت، ربات‌ها یا پیام بدون فرستنده پذیرفته نیست.',
    helpVoteCooldown: 'مهلت رأی هر کاربر در هر گروه جداگانه است و مقدار پیش‌فرض ۱۰ دقیقه است.',
    helpTextTriggers: 'واکنش به ایموجی، متن و رسانهٔ سفارشی نیازمند دریافت پیام مربوط از طرف تلگرام است. در صورت نیاز Privacy Mode را در BotFather خاموش کن.',
    helpVoteFooter: 'هر رأی باید با Reply به پیام عضو هدف ارسال شود.',
    helpGroupHeading: 'آمار گروه',
    helpStats: '/stats آمار کامل و رتبه‌بندی همین گروه را نمایش می‌دهد، حتی امتیازهای منفی.',
    helpGroupFooter: 'آمار هر گروه مستقل است.',
    helpPersonalHeading: 'آمار شخصی',
    helpPersonalSelf: '/mystats آمار خودت را در گروه فعلی نشان می‌دهد.',
    helpPersonalReply: 'برای آمار عضو دیگری، روی پیام او ریپلای کن و /mystats بفرست.',
    helpPersonalPeriod: 'آمار فقط از ابتدای دورهٔ فعلی محاسبه می‌شود.',
    helpAdminHeading: 'تنظیمات مدیران',
    helpAdminIntro: 'مدیران گروه و شناسه‌های تنظیم‌شده در BOT_ADMIN_IDS می‌توانند تنظیمات گروه را تغییر دهند.',
    helpSetCooldown: '/setcooldown &lt;دقیقه&gt; زمان انتظار را از ۰ تا ۶۰ دقیقه تنظیم می‌کند.',
    helpResetStats: '/resetstats دورهٔ جدیدی از آمار را آغاز می‌کند؛ رأی‌های قبلی حذف نمی‌شوند.',
    helpCustomMedia: 'با Reply روی GIF یا Sticker و دستور /trigger رسانه را تنظیم کن؛ با /triggers فهرست را ببین، موارد را تکی حذف کن یا همه را پاک کن. برای هر نوع و هر عملیات حداکثر ۳ رسانه.',
    helpAccountHeading: 'گفت‌وگوی خصوصی و حریم خصوصی',
    helpLanguage: '/language زبان فارسی یا انگلیسی را ذخیره می‌کند.',
    helpPrivacy: 'ربات متن گفتگوها را آرشیو نمی‌کند. برای واکنش به پیام‌های عادی گروه، ممکن است لازم باشد ربات را ادمین کنی و Privacy Mode را از BotFather خاموش کنی. فهرست کاربران در پنل سراسری فقط شامل اعضایی است که پیام یا رویدادشان به ربات رسیده است.',
    languagePrivateOnly: 'برای تغییر زبان، در گفت‌وگوی خصوصی ربات از /language استفاده کن.',
    unnamedGroup: 'گروه',
    helpHome: 'با ریپلای روی پیام یک عضو، از /clown برای افزودن امتیاز و /unclown برای کم‌کردن آن استفاده کن. می‌تونی با 🤡 و 😇 هم رأی بدی.',
    helpVoting: 'رأی‌گیری فقط با ریپلای انجام می‌شه. رأی به خودت، ربات‌ها و پیام‌های بدون فرستنده پذیرفته نیست. هر رأی‌دهنده برای هر گروه Cooldown جداگانه داره.',
    helpStats: 'با /stats رتبه‌بندی و آمار گروه و با /mystats آمار خودت یا کاربر ریپلای‌شده رو ببین.',
    helpAdmin: 'مدیران گروه می‌تونن با /setcooldown زمان انتظار، با /resetstats آمار دوره‌ای و با /trigger و /triggers رسانه‌های سفارشی رو مدیریت کنن.',
    helpMedia: 'با /clowngifs و /clownstickers رسانه‌های گروه رو ببین. برای افزودن رسانه، روی GIF یا Sticker ریپلای کن و /trigger بزن.',
    helpAccount: 'با /language زبان فارسی یا انگلیسی رو انتخاب کن. /admin فقط برای مدیران سراسری بات در دسترسه.',
    helpPrivacy: 'بات فقط پیام‌هایی رو دریافت می‌کنه که تنظیمات Privacy Mode تلگرام اجازه بده. برای ثبت فعالیت کامل گروه، بات باید ادمین گروه باشه و Privacy Mode از طریق BotFather غیرفعال شده باشه.',
    languagePrompt: 'زبان پاسخ‌ها رو انتخاب کن:',
    languageSaved: 'زبان پاسخ‌ها ذخیره شد.',
    adminOnly: '⛔ فقط مدیران گروه اجازه انجام این کار رو دارن.',
    globalAdminOnly: '⛔ این بخش فقط برای مدیران سراسری باته.',
    groupOnly: 'این دستور فقط داخل گروه قابل استفاده است.',
    voteUsage: 'برای رأی دادن، روی پیام عضو موردنظر ریپلای کن و دوباره دستور رو بفرست.',
    voteSelf: 'نمی‌تونی به خودت رأی بدی.',
    voteBot: 'رأی دادن به ربات‌ها امکان‌پذیر نیست.',
    voteMissing: 'فرستنده این پیام قابل شناسایی نیست.',
    voteClown: '🤡 <b>{target}</b> با رأی {voter} یک امتیاز دلقک گرفت!',
    voteUnclown: '😇 یک امتیاز از <b>{target}</b> توسط {voter} کم شد.',
    cooldown: 'برای رأی بعدی باید {minutes} دقیقه صبر کنی.',
    statsEmpty: 'هنوز رأی‌ای در این گروه ثبت نشده.',
    statsTitle: '📊 آمار گروه: {group}',
    statsParticipants: 'شرکت‌کنندگان: {count}',
    statsClown: 'امتیازهای مثبت: {count}',
    statsUnclown: 'امتیازهای منفی: {count}',
    statsNet: 'امتیاز خالص: {count}',
    statsRanked: 'اعضای رتبه‌بندی‌شده: {count}',
    statsSince: 'آمار از: {date}',
    statsPage: 'صفحه {page} از {pages}',
    rank: 'رتبه {rank}. {name}: {score}',
    myStatsTitle: 'آمار {name}',
    myStatsScore: 'امتیاز خالص: {score}',
    myStatsReceived: 'امتیاز مثبت: {score}',
    myStatsRemoved: 'امتیاز منفی: {score}',
    mystatsUnavailable: 'اطلاعات فرستنده این پیام در دسترس نیست.',
    cooldownUsage: 'استفاده: /setcooldown &lt;دقیقه&gt; (از ۰ تا ۶۰)',
    cooldownInvalid: 'عدد معتبر وارد کن.',
    cooldownRange: 'مقدار باید بین ۰ تا ۶۰ دقیقه باشه.',
    cooldownSaved: 'زمان انتظار رأی روی {minutes} دقیقه تنظیم شد.',
    resetConfirm: 'آمار این گروه از همین لحظه صفر نمایش داده می‌شه. رأی‌های قبلی حذف نمی‌شن. ادامه می‌دی؟',
    resetDone: 'آمار دوره‌ای گروه از همین لحظه بازنشانی شد.',
    resetCancelled: 'بازنشانی آمار لغو شد.',
    triggerUsage: 'برای تنظیم رسانه، روی یک GIF، Animation یا Sticker ریپلای کن و /trigger بزن. حداکثر {max} مورد برای هر نوع و هر عملیات.',
    triggerPrompt: 'این رسانه برای کدام عملیات استفاده شود؟',
    triggerSaved: 'رسانه ذخیره شد.',
    triggerRemoved: 'رسانه حذف شد.',
    triggerLimit: 'برای این نوع و عملیات حداکثر {max} رسانه می‌تونی ذخیره کنی.',
    triggerGone: 'رسانه اصلی در دسترس نیست؛ دوباره /trigger رو روی پیام رسانه اجرا کن.',
    triggerNotAdmin: 'فقط مدیران گروه می‌تونن رسانه‌ها رو تغییر بدن.',
    triggerEmpty: 'رسانه سفارشی در این گروه ثبت نشده.',
    triggerSummary: '{count} رسانه ثبت شده. برای حذف همه، دکمه زیر رو بزن.',
    triggerClearConfirm: 'از حذف تمام GIFها و Stickerهای سفارشی این گروه مطمئنی؟',
    triggerCleared: 'تمام رسانه‌های سفارشی حذف شدند.',
    triggerClearCancelled: 'حذف رسانه‌ها لغو شد.',
    triggerPreviewFailed: 'پیش‌نمایش رسانه قابل ارسال نیست.',
    mediaEmpty: 'برای این عملیات رسانه‌ای ثبت نشده.',
    mediaFailed: 'ارسال بعضی رسانه‌ها ناموفق بود. ممکنه file_id قدیمی یا منقضی شده باشه.',
    adminTitle: '🤡 مدیریت سراسری دلقک‌شمار',
    adminGroups: 'گروه‌ها',
    adminGroup: 'گروه: {name}',
    adminStatus: 'وضعیت: {status}',
    adminUsers: 'کاربران شناخته‌شده: {count}',
    adminUsersButton: 'کاربران',
    adminVotes: 'تعداد رأی‌ها: {count}',
    adminEmpty: 'هنوز گروهی ثبت نشده.',
    adminUsersEmpty: 'کاربری برای این گروه ثبت نشده.',
    adminUserLine: '{name} · مثبت {positive} · منفی {negative} · خالص {score}',
    adminGroupsPage: 'گروه {page} از {pages}',
    adminUsersPage: 'کاربر {page} از {pages}',
    adminActive: 'فعال',
    adminLeft: 'خارج‌شده',
    adminUnknown: 'نامشخص',
    adminRosterLimit: 'این فهرست فقط اعضایی را نشان می‌دهد که پیام، رأی یا رویداد عضویتشان به ربات رسیده است؛ تلگرام فهرست کامل اعضای ساکت گروه را در اختیار بات قرار نمی‌دهد.',
    close: 'بستن',
    previous: 'قبلی',
    next: 'بعدی',
    yes: 'بله، ادامه بده',
    no: 'لغو',
    clown: '🤡 دلقک',
    unclown: '😇 کم‌کردن امتیاز',
    remove: 'حذف',
    back: 'بازگشت',
    noMedia: 'هیچ رسانه‌ای ثبت نشده.',
  },
  en: {
    helpIntro: 'Choose a section below to read its instructions.',
    helpHomeHeading: 'Bot features',
    helpHomeVoting: 'Reply to a member message with /clown or /unclown.',
    helpHomeGroupStats: 'Use /stats to view this group’s statistics and leaderboard.',
    helpHomePersonalStats: 'Use /mystats to view your own or the replied member’s score.',
    helpHomeSettings: 'Group admins can manage cooldowns, statistics periods and custom media.',
    helpButtonHome: '🏠 Help',
    helpButtonVoting: '🤡 Voting',
    helpButtonGroupStats: '📊 Group stats',
    helpButtonPersonalStats: '👤 Personal stats',
    helpButtonAdmin: '⚙️ Settings',
    helpButtonAccount: '🔒 More',
    helpVotingHeading: 'Group voting',
    helpVoteAdd: 'Reply to a member message and send /clown or 🤡 to add a point.',
    helpVoteRemove: 'Reply to a member message and send /unclown or 😇 to remove a point.',
    helpVoteLimits: 'Self-votes, bots and messages without a sender are rejected.',
    helpVoteCooldown: 'Each voter has a separate cooldown in every group. The default is 10 minutes.',
    helpTextTriggers: 'Emoji, text and custom-media triggers need Telegram to deliver the matching group messages. Disable Privacy Mode in BotFather when required.',
    helpVoteFooter: 'Every vote must be sent as a reply to the target member’s message.',
    helpGroupHeading: 'Group statistics',
    helpStats: '/stats shows the group leaderboard and statistics, including negative scores.',
    helpGroupFooter: 'Statistics are separate for each group.',
    helpPersonalHeading: 'Personal statistics',
    helpPersonalSelf: '/mystats shows your statistics in the current group.',
    helpPersonalReply: 'Reply to another member’s message and use /mystats to view their statistics.',
    helpPersonalPeriod: 'Statistics are counted from the beginning of the current period.',
    helpAdminHeading: 'Group settings',
    helpAdminIntro: 'Group administrators and IDs listed in BOT_ADMIN_IDS can update group settings.',
    helpSetCooldown: '/setcooldown &lt;minutes&gt; changes the voting cooldown from 0 to 60 minutes.',
    helpResetStats: '/resetstats starts a new statistics period; previous votes are kept.',
    helpCustomMedia: 'Reply to a GIF or sticker with /trigger to configure it. Use /triggers to list, remove one, or clear all. Up to three items per media type and action.',
    helpAccountHeading: 'Private chat and privacy',
    helpLanguage: '/language saves your preferred language, Persian or English.',
    helpPrivacy: 'The bot does not archive conversations. To react to ordinary group messages, make it an admin and disable Privacy Mode in BotFather when needed. The global admin panel lists only users whose messages or membership events were delivered to the bot.',
    languagePrivateOnly: 'Use /language in the bot’s private chat to change your language.',
    unnamedGroup: 'Group',
    start: '🤡 Welcome to Clown Counter! Use /help to see what the bot can do.',
    helpTitle: '🤡 Clown Counter help',
    helpHome: 'Reply to a member’s message and use /clown to add a point or /unclown to remove one. You can also vote with 🤡 and 😇.',
    helpVoting: 'Voting requires a reply. Self-votes, bots and messages without a sender are rejected. Each voter has a separate cooldown per group.',
    helpStats: 'Use /stats for group rankings and /mystats for your own or the replied member’s statistics.',
    helpAdmin: 'Group admins can manage the vote cooldown with /setcooldown, period statistics with /resetstats, and custom media with /trigger and /triggers.',
    helpMedia: 'Use /clowngifs and /clownstickers to send group media. Reply to a GIF or sticker with /trigger to configure it.',
    helpAccount: 'Use /language to choose Persian or English. /admin is available only to global bot admins.',
    helpPrivacy: 'The bot only receives messages allowed by Telegram privacy settings. To record group activity, make it a group admin and disable Privacy Mode in BotFather.',
    languagePrompt: 'Choose the reply language:',
    languageSaved: 'Your language preference has been saved.',
    adminOnly: '⛔ Only group administrators can do this.',
    globalAdminOnly: '⛔ This area is for global bot administrators only.',
    groupOnly: 'This command can only be used in a group.',
    voteUsage: 'Reply to the target member’s message and send the command again.',
    voteSelf: 'You cannot vote for yourself.',
    voteBot: 'You cannot vote for a bot.',
    voteMissing: 'The sender of that message cannot be identified.',
    voteClown: '🤡 <b>{target}</b> received a clown point from {voter}!',
    voteUnclown: '😇 {voter} removed one point from <b>{target}</b>.',
    cooldown: 'Please wait {minutes} minute(s) before voting again.',
    statsEmpty: 'No votes have been recorded in this group yet.',
    statsTitle: '📊 Group statistics: {group}',
    statsParticipants: 'Participants: {count}',
    statsClown: 'Positive points: {count}',
    statsUnclown: 'Negative points: {count}',
    statsNet: 'Net score: {count}',
    statsRanked: 'Ranked members: {count}',
    statsSince: 'Statistics since: {date}',
    statsPage: 'Page {page} of {pages}',
    rank: 'Rank {rank}. {name}: {score}',
    myStatsTitle: '{name} statistics',
    myStatsScore: 'Net score: {score}',
    myStatsReceived: 'Positive points: {score}',
    myStatsRemoved: 'Negative points: {score}',
    mystatsUnavailable: 'The sender of this message is unavailable.',
    cooldownUsage: 'Usage: /setcooldown &lt;minutes&gt; (0 to 60)',
    cooldownInvalid: 'Enter a valid number.',
    cooldownRange: 'The value must be between 0 and 60 minutes.',
    cooldownSaved: 'The vote cooldown is now {minutes} minute(s).',
    resetConfirm: 'Statistics will start a new period now. Old votes are kept. Continue?',
    resetDone: 'The group statistics period has been reset.',
    resetCancelled: 'Statistics reset cancelled.',
    triggerUsage: 'Reply to a GIF, animation or sticker with /trigger. Up to {max} items per media type and action.',
    triggerPrompt: 'Which action should use this media?',
    triggerSaved: 'Media saved.',
    triggerRemoved: 'Media removed.',
    triggerLimit: 'You can save up to {max} items for this media type and action.',
    triggerGone: 'The original media is unavailable. Run /trigger again as a reply to it.',
    triggerNotAdmin: 'Only group administrators can change custom media.',
    triggerEmpty: 'No custom media is configured for this group.',
    triggerSummary: '{count} media item(s) saved. Use the button below to remove all.',
    triggerClearConfirm: 'Are you sure you want to remove all custom GIFs and stickers from this group?',
    triggerCleared: 'All custom media has been removed.',
    triggerClearCancelled: 'Media removal cancelled.',
    triggerPreviewFailed: 'The media preview could not be sent.',
    mediaEmpty: 'No media is configured for this action.',
    mediaFailed: 'Some media could not be sent. Its file_id may be old or expired.',
    adminTitle: '🤡 Clown Counter global admin',
    adminGroups: 'Groups',
    adminGroup: 'Group: {name}',
    adminStatus: 'Status: {status}',
    adminUsers: 'Known users: {count}',
    adminUsersButton: 'Users',
    adminVotes: 'Votes: {count}',
    adminEmpty: 'No groups have been recorded yet.',
    adminUsersEmpty: 'No users have been recorded for this group.',
    adminUserLine: '{name} · positive {positive} · negative {negative} · net {score}',
    adminGroupsPage: 'Groups page {page} of {pages}',
    adminUsersPage: 'Users page {page} of {pages}',
    adminActive: 'Active',
    adminLeft: 'Left',
    adminUnknown: 'Unknown',
    adminRosterLimit: 'This list includes only users observed through messages, votes or membership updates. Telegram does not expose a full roster of silent members to bots.',
    close: 'Close',
    previous: 'Previous',
    next: 'Next',
    yes: 'Yes, continue',
    no: 'Cancel',
    clown: '🤡 Clown',
    unclown: '😇 Unclown',
    remove: 'Remove',
    back: 'Back',
    noMedia: 'No custom media is configured.',
  },
};

export function t(locale, key, values = {}) {
  const language = locale === 'en' ? 'en' : 'fa';
  let text = MESSAGES[language][key] ?? MESSAGES.en[key] ?? key;
  for (const [name, value] of Object.entries(values)) {
    text = text.replaceAll('{' + name + '}', String(value));
  }
  return text;
}

export function localeForUser(preference, telegramLanguage) {
  if (preference === 'fa' || preference === 'en') return preference;
  return String(telegramLanguage ?? '').toLowerCase().startsWith('en') ? 'en' : 'fa';
}

export function normalizeDigits(input) {
  return String(input).replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

export function normalizeTriggerText(input) {
  return String(input ?? '')
    .normalize('NFKC')
    .replace(/[\u200e\u200f\u2066-\u2069]/g, '')
    .trim()
    .replace(/[!.?،؛؟]+$/u, '')
    .trim()
    .toLowerCase();
}

export function triggerAction(input) {
  const text = normalizeTriggerText(input);
  if (['🤡', 'clown', 'دلقک'].includes(text)) return 'clown';
  if (['😇', 'unclown', 'angel', 'ستون', 'آدم عاقل'].includes(text)) return 'unclown';
  return null;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function parsePage(value, maxPage = 100000) {
  const normalized = normalizeDigits(value);
  if (!/^\d{1,6}$/.test(normalized)) return null;
  const page = Number(normalized);
  return Number.isSafeInteger(page) && page <= maxPage ? page : null;
}

export function parseCooldown(value) {
  const normalized = normalizeDigits(String(value ?? '').trim());
  if (!/^\d+$/.test(normalized)) return null;
  const minutes = Number(normalized);
  return Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 60 ? minutes : null;
}

export function rankDecoration(rank) {
  if (rank === 1) return '👑 🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return '#' + rank;
}

export function commandFromText(input, username) {
  const match = /^\/([a-z0-9_]+)(?:@([a-z0-9_]+))?(?:\s+([\s\S]*))?$/i.exec(String(input ?? '').trim());
  if (!match) return null;
  if (match[2] && username && match[2].toLowerCase() !== username.toLowerCase()) return null;
  return { name: match[1].toLowerCase(), args: (match[3] ?? '').trim() };
}
