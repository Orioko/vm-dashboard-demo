import http from 'node:http';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readTelegramConfig } from './config.js';
import { createTelegram } from './telegram.js';

const TOKEN = `123456:${'a'.repeat(35)}`;

let server;
let requests;
let reply;
let telegram;

beforeEach(async () => {
  requests = [];
  reply = { status: 200, body: { ok: true, result: {} } };
  server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ url: req.url, body: JSON.parse(Buffer.concat(chunks)) });
    res.writeHead(reply.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  telegram = createTelegram({ token: TOKEN, chatId: '42', apiUrl: `http://127.0.0.1:${server.address().port}` });
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
});

describe('Telegram', () => {
  it('sends plain text to the chat', async () => {
    await telegram.send('web_1 <b>stopped</b>');
    expect(requests[0].url).toBe(`/bot${TOKEN}/sendMessage`);
    expect(requests[0].body).toMatchObject({ chat_id: '42', text: 'web_1 <b>stopped</b>' });
    expect(requests[0].body).not.toHaveProperty('parse_mode');
  });

  it('tells a refusal from a request to slow down', async () => {
    reply = { status: 403, body: { ok: false, description: 'bot was blocked by the user' } };
    await expect(telegram.send('x')).rejects.toMatchObject({ permanent: true, message: /blocked by the user/ });

    reply = { status: 429, body: { ok: false, description: 'slow down', parameters: { retry_after: 7 } } };
    await expect(telegram.send('x')).rejects.toMatchObject({ permanent: false, retryAfterMs: 7000 });
  });

  it('never puts the token in an error', async () => {
    server.close();
    server.closeAllConnections();
    const error = await telegram.send('x').catch((reason) => reason);
    expect(error).toMatchObject({ permanent: false });
    expect(error.message).toMatch(/^Telegram is not reachable/);
    expect(`${error.stack} ${JSON.stringify(error)}`).not.toContain(TOKEN);
  });
});

describe('Telegram settings', () => {
  it('are optional, but not by halves', () => {
    expect(readTelegramConfig({})).toBeNull();
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-100123' })).toEqual({
      token: TOKEN,
      chatId: '-100123',
    });
    expect(() => readTelegramConfig({ TELEGRAM_BOT_TOKEN: TOKEN })).toThrow('npm run telegram -- chats');
    expect(() => readTelegramConfig({ TELEGRAM_CHAT_ID: '1' })).toThrow('TELEGRAM_BOT_TOKEN is not');
  });

  it('are refused without repeating a malformed token', () => {
    const read = () => readTelegramConfig({ TELEGRAM_BOT_TOKEN: 'my-secret', TELEGRAM_CHAT_ID: '1' });
    expect(read).toThrow('TELEGRAM_BOT_TOKEN must look like');
    expect(read).not.toThrow('my-secret');
  });
});
