import { createAuth } from './auth/auth.js';
import { createUserDirectory } from './auth/usersFile.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

function parseSessionHours(value) {
  const hours = Number(value ?? 12);
  if (!Number.isFinite(hours) || hours <= 0) throw new Error('AUTH_SESSION_HOURS must be a positive number');
  return hours;
}

export function createAuthFromEnv(env, { host, simulation, allowsActions = false }) {
  const file = env.AUTH_USERS_FILE;

  if (!file) {
    if (allowsActions) {
      throw new Error('PROXMOX_ALLOW_ACTIONS needs a login, so that every action has an author. Set AUTH_USERS_FILE.');
    }
    if (simulation || LOOPBACK_HOSTS.has(host) || env.AUTH_DISABLED === '1') return null;
    throw new Error(
      `Refusing to show a real inventory on ${host} without a login. ` +
        'Set AUTH_USERS_FILE, or AUTH_DISABLED=1 if a reverse proxy authenticates users.',
    );
  }

  const users = createUserDirectory(file);
  if (users.count() === 0) {
    throw new Error(`${file} has no users. Add one with: npm run users -- add <name> --role operator`);
  }

  return createAuth({
    users,
    sessionHours: parseSessionHours(env.AUTH_SESSION_HOURS),
    secureCookie: env.AUTH_COOKIE_SECURE === '1',
  });
}
