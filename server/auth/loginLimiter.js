const WINDOW_MS = 15 * 60_000;
const MAX_PER_USER = 5;
const MAX_PER_ADDRESS = 30;

export function createLoginLimiter({ now = Date.now } = {}) {
  const attempts = new Map();

  function removeExpired() {
    for (const [key, { resetAt }] of attempts) {
      if (resetAt <= now()) attempts.delete(key);
    }
  }

  const userKey = (address, name) => `${address}|${name}`;

  return {
    // Attempts are counted before the password check, so parallel requests cannot slip past the limit.
    register(address, name) {
      removeExpired();

      const limits = [
        [address, MAX_PER_ADDRESS],
        [userKey(address, name), MAX_PER_USER],
      ];
      const exceeded = limits
        .map(([key, max]) => ({ entry: attempts.get(key), max }))
        .filter(({ entry, max }) => entry && entry.count >= max);
      if (exceeded.length > 0) {
        const resetAt = Math.max(...exceeded.map(({ entry }) => entry.resetAt));
        return { allowed: false, retryAfterSeconds: Math.ceil((resetAt - now()) / 1000) };
      }

      for (const [key] of limits) {
        const entry = attempts.get(key) ?? { count: 0, resetAt: now() + WINDOW_MS };
        entry.count += 1;
        attempts.set(key, entry);
      }
      return { allowed: true };
    },
    succeeded(address, name) {
      const entry = attempts.get(address);
      if (entry) entry.count -= 1;
      attempts.delete(userKey(address, name));
    },
  };
}
