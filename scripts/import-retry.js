export const IMPORT_RETRY_DELAYS_MS = Object.freeze([1_000, 2_000, 4_000]);

export function isRetryableGatewayFailure(output) {
  return typeof output === 'string' && /\\bHTTP\\s+(?:502|503|504)\\b/i.test(output);
}

export function getImportRetryDelayMs(retryIndex) {
  if (!Number.isInteger(retryIndex) || retryIndex < 0) return null;
  return IMPORT_RETRY_DELAYS_MS[retryIndex] ?? null;
}
