import http from 'node:http';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { createProxmoxClient } from './client.js';

let server;
let client;
let onRequest;

beforeEach(async () => {
  server = http.createServer((req, res) => onRequest(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = new URL(`http://127.0.0.1:${server.address().port}`);
  client = createProxmoxClient({ url, tokenId: 'a@pve!b', tokenSecret: 'c' });
});

afterEach(() => {
  client.close();
  server.closeAllConnections();
  server.close();
});

const answer = (res, data) => res.end(JSON.stringify({ data }));

it('repeats a read when an idle connection was closed under it', async () => {
  const served = new WeakSet();
  onRequest = (req, res) => {
    if (served.has(req.socket)) return req.socket.destroy();
    served.add(req.socket);
    answer(res, 'ok');
  };

  expect(await client.get('/version')).toBe('ok');
  expect(await client.get('/version')).toBe('ok');
});

it('does not repeat a read on a fresh connection', async () => {
  let requests = 0;
  onRequest = (req) => {
    requests += 1;
    req.socket.destroy();
  };

  await expect(client.get('/version')).rejects.toThrow('ECONNRESET');
  expect(requests).toBe(1);
});

it('never repeats a command, because it may have been carried out', async () => {
  let commands = 0;
  onRequest = (req, res) => {
    if (req.method === 'GET') return answer(res, 'ok');
    commands += 1;
    req.socket.destroy();
  };

  await client.get('/version');
  await expect(client.command('POST', '/nodes/pve1/qemu/100/status/start')).rejects.toThrow('ECONNRESET');
  expect(commands).toBe(1);
});
