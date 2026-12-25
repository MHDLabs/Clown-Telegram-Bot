import test from 'node:test';
import assert from 'node:assert/strict';
import { tursoPipelineUrl } from '../tgcloud/lib/tursoUrl.js';

test('normalizes a libsql Turso URL to its HTTPS pipeline endpoint', () => {
  assert.equal(
    tursoPipelineUrl('libsql://clown-counter-org.turso.io'),
    'https://clown-counter-org.turso.io/v2/pipeline',
  );
});

test('accepts HTTPS URLs and removes path, query, fragment, and default port', () => {
  assert.equal(
    tursoPipelineUrl('https://Clown-Counter-Org.turso.io:443/old/path?x=1#fragment'),
    'https://clown-counter-org.turso.io/v2/pipeline',
  );
});

test('rejects unsupported schemes and non-Turso hostnames', () => {
  for (const value of [
    'http://clown-counter-org.turso.io',
    'ftp://clown-counter-org.turso.io',
    'https://turso.io',
    'https://clown-counter-org.turso.io.evil.example',
    'https://clown_counter.turso.io',
    'https://bad..turso.io',
    'https://-bad.turso.io',
    'https://bad-.turso.io',
    'https://clown-counter-org.turso.io:8443',
    'https://user:pass@clown-counter-org.turso.io',
    'not-a-url',
  ]) {
    assert.throws(() => tursoPipelineUrl(value), /Turso URL/);
  }
});
