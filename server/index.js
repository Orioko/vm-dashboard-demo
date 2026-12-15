import http from 'node:http';

import { WebSocket, WebSocketServer } from 'ws';

import { createMockApi } from './mockApi.js';

const PORT = Number(process.env.API_PORT ?? 4000);
const VM_COUNT = Number(process.env.VM_COUNT ?? 10_000);
const EVENTS_PER_SECOND = Number(process.env.EVENTS_PER_SECOND ?? 500);
const SNAPSHOT_DELAY_MS = Number(process.env.SNAPSHOT_DELAY_MS ?? 300);

const api = createMockApi({
  vmCount: VM_COUNT,
  eventsPerSecond: EVENTS_PER_SECOND,
  snapshotDelayMs: SNAPSHOT_DELAY_MS,
});
const wss = new WebSocketServer({ noServer: true });

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);

  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    return null;
  }
}

async function handleRequest(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const body = req.method === 'POST' ? await readJson(req) : undefined;
  const response = await api.handle(req.method, pathname, body);

  res.writeHead(response.status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(response.body));
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error(error);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
  });
});

server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://localhost').pathname !== '/ws') {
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
});

api.start();
server.listen(PORT, () => {
  console.log(`Mock API on http://localhost:${PORT}: ${VM_COUNT} VMs, ~${EVENTS_PER_SECOND} events/s`);
});
