import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMPORT_RETRY_DELAYS_MS,
  getImportRetryDelayMs,
  isRetryableGatewayFailure,
} from '../scripts/import-retry.js';

test('retries only transient gateway responses', () => {
  for (const status of [502, 503, 504]) {
    assert.equal(isRetryableGatewayFailure(`Invalid response from server. HTTP ${status}`), true);
  }
  for (const status of [400, 401, 403, 404, 429, 500]) {
    assert.equal(isRetryableGatewayFailure(`Request failed. HTTP ${status}`), false);
  }
  assert.equal(isRetryableGatewayFailure('network unavailable'), false);
  assert.equal(isRetryableGatewayFailure(null), false);
});

test('uses a bounded exponential retry schedule', () => {
  assert.deepEqual([...IMPORT_RETRY_DELAYS_MS], [1_000, 2_000, 4_000]);
  assert.equal(getImportRetryDelayMs(0), 1_000);
  assert.equal(getImportRetryDelayMs(1), 2_000);
  assert.equal(getImportRetryDelayMs(2), 4_000);
  assert.equal(getImportRetryDelayMs(3), null);
  assert.equal(getImportRetryDelayMs(-1), null);
  assert.equal(getImportRetryDelayMs(1.5), null);
});
