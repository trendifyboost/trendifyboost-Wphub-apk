import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../services/rateLimit';

test('the limiter allows up to the limit then blocks with a retry hint', () => {
  const clock = { value: 0 };
  const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => clock.value });

  assert.equal(limiter.check('ip-1').allowed, true);
  assert.equal(limiter.check('ip-1').allowed, true);
  const third = limiter.check('ip-1');
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);

  const blocked = limiter.check('ip-1');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);
});

test('keys are independent and windows reset', () => {
  const clock = { value: 0 };
  const limiter = createRateLimiter({ limit: 2, windowMs: 30_000, now: () => clock.value });

  limiter.check('ip-1');
  limiter.check('ip-1');
  assert.equal(limiter.check('ip-1').allowed, false);
  assert.equal(limiter.check('ip-2').allowed, true);

  clock.value += 30_001;
  assert.equal(limiter.check('ip-1').allowed, true);
});
