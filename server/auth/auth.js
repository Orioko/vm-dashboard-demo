import { json } from '../response.js';
import { readSessionCookie, sessionCookie } from './cookies.js';
import { createLoginLimiter } from './loginLimiter.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { createSessions } from './sessions.js';

const MAX_PASSWORD_LENGTH = 1024;

export function createAuth({ users, sessionHours, secureCookie = false, now = Date.now }) {
  const lifetimeMs = sessionHours * 3_600_000;
  const sessions = createSessions({ users, lifetimeMs, now });
  const limiter = createLoginLimiter({ now });
  const unknownUserHash = hashPassword('no such user');

  const authenticate = (headers) => sessions.fromToken(readSessionCookie(headers.cookie));

  const cookieFor = (req, token, maxAgeSeconds) =>
    sessionCookie(token, { maxAgeSeconds, secure: secureCookie || req.headers['x-forwarded-proto'] === 'https' });

  async function login(req, body) {
    const { name, password } = body ?? {};
    const valid = typeof name === 'string' && typeof password === 'string' && password.length <= MAX_PASSWORD_LENGTH;
    if (!valid) return json(400, { error: 'Enter a user name and a password' });

    const address = req.socket.remoteAddress;
    const accountName = name.slice(0, 64);
    const attempt = limiter.register(address, accountName);
    if (!attempt.allowed) {
      const minutes = Math.ceil(attempt.retryAfterSeconds / 60);
      return {
        ...json(429, { error: `Too many attempts. Try again in ${minutes} min` }),
        headers: { 'Retry-After': String(attempt.retryAfterSeconds) },
      };
    }

    // An unknown name costs the same time as a wrong password, so names cannot be guessed by timing.
    const user = users.find(name);
    const matches = await verifyPassword(password, user?.passwordHash ?? (await unknownUserHash));
    if (!user || !matches) return json(401, { error: 'Wrong user name or password' });

    limiter.succeeded(address, accountName);
    const token = sessions.create(user);
    return {
      ...json(200, { authRequired: true, user: { name: user.name, role: user.role } }),
      headers: { 'Set-Cookie': cookieFor(req, token, lifetimeMs / 1000) },
    };
  }

  function logout(req) {
    const session = authenticate(req.headers);
    if (session) sessions.remove(session.id);
    return { ...json(200, { authRequired: true, user: null }), headers: { 'Set-Cookie': cookieFor(req, '', 0) } };
  }

  return { authenticate, isActive: sessions.isActive, login, logout };
}
