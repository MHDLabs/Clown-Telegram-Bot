/**
 * Telegram Rich HTML treats source newlines as whitespace rather than visual breaks.
 * Convert them to explicit <br> elements before sending or editing a rich message.
 */
export function normalizeRichHtml(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n/g, '<br>');
}
