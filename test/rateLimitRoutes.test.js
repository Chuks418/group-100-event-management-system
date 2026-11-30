
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createAppServer } from '../src/http/app.js';
import { createApiRouter } from '../src/http/routes.js';
import { createRateLimiter } from '../src/lib/rateLimit.js';

let server;
let baseUrl;

before(async () => {
  const router = createApiRouter(
    {},
    {},
    {
      login: async () => ({
        token: 'test-token',
        user: { id: 'test-user' },
      }),
    },
    {},
    {},
    {},
    {
      loginRateLimiter: createRateLimiter({
        limit: 1,
        windowMs: 60_000,
      }),
      checkinRateLimiter: createRateLimiter({
        limit: 1,
        windowMs: 60_000,
      }),
    },
  );

  server = createAppServer({ router });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
});

async function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('rate-limits repeated login attempts and returns Retry-After', async () => {
  const first = await post('/api/auth/login', {
    email: 'test@example.com',
    password: 'Password123!',
  });

  assert.equal(first.status, 200);

  const second = await post('/api/auth/login', {
    email: 'test@example.com',
    password: 'Password123!',
  });

  assert.equal(second.status, 429);

  const data = await second.json();

  assert.equal(data.error.code, 'RATE_LIMITED');
  assert.equal(second.headers.get('retry-after'), '60');
});

test('rate-limits repeated check-in attempts before authentication', async () => {
  const first = await post('/api/checkin', {
    ticketToken: 'test-token',
    eventId: 'test-event',
  });

  assert.equal(first.status, 401);

  const second = await post('/api/checkin', {
    ticketToken: 'test-token',
    eventId: 'test-event',
  });

  assert.equal(second.status, 429);

  const data = await second.json();

  assert.equal(data.error.code, 'RATE_LIMITED');
  assert.equal(second.headers.get('retry-after'), '60');
});
