import { createHash, randomBytes } from 'node:crypto';

const digest = (token) => createHash('sha256').update(token).digest('hex');

export function createSessions({ users, lifetimeMs, now = Date.now }) {
  const sessions = new Map();

  function resolve(id) {
    const session = sessions.get(id);
    if (!session) return null;

    const user = users.find(session.name);
    if (now() < session.expiresAt && user?.passwordHash === session.passwordHash) {
      return { id, user: { name: user.name, role: user.role } };
    }

    sessions.delete(id);
    return null;
  }

  return {
    create({ name, passwordHash }) {
      for (const id of [...sessions.keys()]) resolve(id);

      const token = randomBytes(32).toString('base64url');
      sessions.set(digest(token), { name, passwordHash, expiresAt: now() + lifetimeMs });
      return token;
    },
    fromToken: (token) => (token ? resolve(digest(token)) : null),
    isActive: (id) => resolve(id) !== null,
    remove: (id) => sessions.delete(id),
  };
}
