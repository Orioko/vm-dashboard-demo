import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { createAuth } from './auth/auth.js';
import { hashPassword } from './auth/passwords.js';
import { createUserDirectory, writeUsers } from './auth/usersFile.js';
import { createDashboardServer } from './httpServer.js';
import { createMockApi } from './mockApi.js';

const PASSWORD = 'correct horse battery';
let passwordHash;
let directory;
let file;
let server;
let base;
let time;

const user = (name, role) => ({ name, role, passwordHash });

const post = (pathname, body, headers = {}) =>
  fetch(base + pathname, { method: 'POST', headers, body: JSON.stringify(body) });

const signIn = (name, password = PASSWORD) => post('/api/login', { name, password });

async function cookieOf(name) {
  const response = await signIn(name);
  expect(response.status).toBe(200);
  return response.headers.get('set-cookie').split(';')[0];
}

const openSocket = (headers = {}) =>
  new Promise((resolve) => {
    const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers });
    socket.on('open', () => resolve(socket));
    socket.on('error', () => resolve(null));
  });

const closed = (socket) => new Promise((resolve) => socket.on('close', resolve));

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  directory = mkdtempSync(path.join(tmpdir(), 'vm-dashboard-'));
  file = path.join(directory, 'users.json');
  writeUsers(file, [user('anna', 'operator'), user('bob', 'viewer')]);
  time = Date.now();

  const auth = createAuth({ users: createUserDirectory(file), sessionHours: 1, now: () => time });
  const api = createMockApi({ vmCount: 2, eventsPerSecond: 0, snapshotDelayMs: 0 });
  server = createDashboardServer({ api, auth, serveStatic: async () => null, sessionCheckMs: 20 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('dashboard server with login', () => {
  it('gives nothing away without a session', async () => {
    expect((await fetch(`${base}/api/vms`)).status).toBe(401);
    expect((await fetch(`${base}/api/tasks`)).status).toBe(401);
    expect((await post('/api/actions', {})).status).toBe(401);
    expect(await openSocket()).toBeNull();
    expect(await (await fetch(`${base}/api/session`)).json()).toEqual({ authRequired: true, user: null });
  });

  it('opens the API and the event stream after a login', async () => {
    const cookie = await cookieOf('anna');

    expect((await fetch(`${base}/api/vms`, { headers: { cookie } })).status).toBe(200);
    expect(await openSocket({ cookie })).not.toBeNull();
    const session = await (await fetch(`${base}/api/session`, { headers: { cookie } })).json();
    expect(session.user).toEqual({ name: 'anna', role: 'operator' });
  });

  it('protects the cookie from scripts and other sites', async () => {
    const plain = (await signIn('anna')).headers.get('set-cookie');
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Strict');
    expect(plain).not.toContain('Secure');

    const proxied = await post('/api/login', { name: 'anna', password: PASSWORD }, { 'x-forwarded-proto': 'https' });
    expect(proxied.headers.get('set-cookie')).toContain('Secure');
  });

  it('answers a wrong password and an unknown user the same way', async () => {
    const wrong = await signIn('anna', 'nope');
    const unknown = await signIn('nobody', 'nope');

    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it('blocks password guessing, also with parallel requests, and lets the user in later', async () => {
    const statuses = await Promise.all(Array.from({ length: 8 }, async () => (await signIn('anna', 'nope')).status));
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);

    const blocked = await signIn('anna');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await signIn('bob')).status).toBe(200);

    time += 16 * 60_000;
    expect((await signIn('anna')).status).toBe(200);
  });

  it('does not let a viewer run actions', async () => {
    const body = { action: 'start', vmIds: ['vm-00001'] };

    expect((await post('/api/actions', body, { cookie: await cookieOf('bob') })).status).toBe(403);
    expect((await post('/api/actions', body, { cookie: await cookieOf('anna') })).status).toBe(202);
  });

  it('rejects requests sent by other sites', async () => {
    const cookie = await cookieOf('anna');
    const origin = 'https://evil.example';

    expect((await post('/api/logout', {}, { cookie, origin })).status).toBe(403);
    expect(await openSocket({ cookie, origin })).toBeNull();
  });

  it('ends the session and its sockets on sign-out', async () => {
    const cookie = await cookieOf('anna');
    const socket = await openSocket({ cookie });

    await Promise.all([closed(socket), post('/api/logout', {}, { cookie })]);
    expect((await fetch(`${base}/api/vms`, { headers: { cookie } })).status).toBe(401);
  });

  it('closes open sockets when the session expires', async () => {
    const socket = await openSocket({ cookie: await cookieOf('anna') });
    time += 3_600_001;
    await closed(socket);
  });

  it('applies removed users and changed roles without a restart', async () => {
    const [anna, bob] = [await cookieOf('anna'), await cookieOf('bob')];
    const socket = await openSocket({ cookie: anna });
    writeUsers(file, [user('bob', 'operator')]);

    await closed(socket);
    expect((await fetch(`${base}/api/vms`, { headers: { cookie: anna } })).status).toBe(401);
    const session = await (await fetch(`${base}/api/session`, { headers: { cookie: bob } })).json();
    expect(session.user.role).toBe('operator');
  });

  it('keeps the previous users when the file becomes unreadable', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writeFileSync } = await import('node:fs');
    writeFileSync(file, '{ broken');

    expect((await signIn('anna')).status).toBe(200);
    log.mockRestore();
  });
});
