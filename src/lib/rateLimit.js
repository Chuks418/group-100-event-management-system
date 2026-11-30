
export function createRateLimiter({
  limit,
  windowMs,
  clock = () => Date.now(),
}) {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new TypeError('Rate limit must be a positive integer');
  }

  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new TypeError('Rate-limit window must be positive');
  }

  const clients = new Map();

  return {
    check(key) {
      if (typeof key !== 'string' || !key.trim()) {
        key = 'unknown';
      }

      const now = clock();
      let client = clients.get(key);

      if (!client || now >= client.resetAt) {
        client = {
          count: 0,
          resetAt: now + windowMs,
        };
      }

      if (client.count >= limit) {
        return {
          allowed: false,
          limit,
          remaining: 0,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((client.resetAt - now) / 1000),
          ),
        };
      }

      client.count += 1;
      clients.set(key, client);

      return {
        allowed: true,
        limit,
        remaining: limit - client.count,
        retryAfterSeconds: 0,
      };
    },

    reset(key) {
      clients.delete(key);
    },

    clear() {
      clients.clear();
    },
  };
}
