
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRateLimiter } from '../src/lib/rateLimit.js';

test('allows requests up to the configured limit', () => {
  const limiter = createRateLimiter({
    limit: 3,
    windowMs: 60_000,
  });

  assert.equal(limiter.check('192.168.1.1').allowed, true);
  assert.equal(limiter.check('192.168.1.1').allowed, true);
  assert.equal(limiter.check('192.168.1.1').allowed, true);
});

test('blocks requests after the configured limit', () => {
  const limiter = createRateLimiter({
    limit: 2,
    windowMs: 60_000,
  });

  limiter.check('192.168.1.1');
  limiter.check('192.168.1.1');

  const result = limiter.check('192.168.1.1');

  assert.equal(result.allowed, false);
  assert.equal(result.remaining, 0);
  assert.equal(result.retryAfterSeconds, 60);
});

test('tracks different IP addresses independently', () => {
  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 60_000,
  });

  assert.equal(limiter.check('192.168.1.1').allowed, true);
  assert.equal(limiter.check('192.168.1.1').allowed, false);
  assert.equal(limiter.check('192.168.1.2').allowed, true);
});

test('resets the limit after the time window expires', () => {
  let now = 1_000;

  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 10_000,
    clock: () => now,
  });

  assert.equal(limiter.check('192.168.1.1').allowed, true);
  assert.equal(limiter.check('192.168.1.1').allowed, false);

  now = 11_000;

  assert.equal(limiter.check('192.168.1.1').allowed, true);
});

test('reset clears the limit for one IP address', () => {
  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 60_000,
  });

  limiter.check('192.168.1.1');

  assert.equal(limiter.check('192.168.1.1').allowed, false);

  limiter.reset('192.168.1.1');

  assert.equal(limiter.check('192.168.1.1').allowed, true);
});

test('clear resets limits for all IP addresses', () => {
  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 60_000,
  });

  limiter.check('192.168.1.1');
  limiter.check('192.168.1.2');

  limiter.clear();

  assert.equal(limiter.check('192.168.1.1').allowed, true);
  assert.equal(limiter.check('192.168.1.2').allowed, true);
});
