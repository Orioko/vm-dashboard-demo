import http from 'node:http';
import { fileURLToPath } from 'node:url';

import { WebSocket, WebSocketServer } from 'ws';

import { createBackend } from './createBackend.js';
import { isSameOrigin } from './sameOrigin.js';
import { createStaticFiles } from './staticFiles.js';

const PORT = Number(process.env.API_PORT ?? 4000);
const HOST = process.env.HOST ?? '127.0.0.1';
const MAX_BODY_BYTES = 1024 * 1024;

const { api, description } = createBackend(process.env);
const serveStatic = createStaticFiles(fileURLToPath(new URL('../dist', import.meta.url)));
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    return null;
  }
}

async function handleRequest(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    const file = await serveStatic(pathname);
    if (file) {
      res.writeHead(200, file.headers);
      res.end(file.body);
      return;
    }
  }

  const body = req.method === 'POST' ? await readJson(req) : undefined;
  const response = await api.handle(req.method, pathname, body);

  res.writeHead(response.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(response.body));
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
  });
});

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws' || !isSameOrigin(req.headers)) {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  const connection = api.connect({
    send: (message) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    },
    terminate: () => ws.terminate(),
  });

  ws.on('message', (raw) => connection.receive(raw.toString()));
  ws.on('close', () => connection.disconnect());
  ws.on('error', () => ws.terminate());
});

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));

api.start();
server.listen(PORT, HOST, () => {
  console.log(`VM Dashboard on http://${HOST}:${PORT}: ${description}`);
});
