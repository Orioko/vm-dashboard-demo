import http from 'node:http';

import { WebSocket, WebSocketServer } from 'ws';

import { json } from './response.js';
import { isSameOrigin } from './sameOrigin.js';

const MAX_BODY_BYTES = 1024 * 1024;
const SESSION_CHECK_MS = 15_000;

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

export function createDashboardServer({ api, auth, serveStatic, sessionCheckMs = SESSION_CHECK_MS }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const socketSessions = new Map();

  function closeEndedSessions() {
    for (const [ws, sessionId] of socketSessions) {
      if (!auth.isActive(sessionId)) ws.terminate();
    }
  }

  async function handleApi(req, pathname) {
    const isPost = req.method === 'POST';
    if (isPost && !isSameOrigin(req.headers)) return json(403, { error: 'Cross-origin request rejected' });

    const body = isPost ? await readJson(req) : undefined;
    if (!auth) return api.handle(req.method, pathname, body);

    const session = auth.authenticate(req.headers);

    if (req.method === 'GET' && pathname === '/api/session') {
      return json(200, { authRequired: true, user: session?.user ?? null });
    }
    if (isPost && pathname === '/api/login') return auth.login(req, body);
    if (isPost && pathname === '/api/logout') {
      const response = auth.logout(req);
      closeEndedSessions();
      return response;
    }

    if (!session) return json(401, { error: 'Your session has ended, sign in again' });
    if (isPost && session.user.role !== 'operator') return json(403, { error: 'Your role does not allow this' });
    return api.handle(req.method, pathname, body, session.user);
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

    const { status, body, headers } = await handleApi(req, pathname);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    });
  });

  server.on('upgrade', (req, socket, head) => {
    const session = auth?.authenticate(req.headers) ?? null;
    if (req.url !== '/ws' || !isSameOrigin(req.headers) || (auth && !session)) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      if (session) socketSessions.set(ws, session.id);
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const connection = api.connect({
      send: (message) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(message);
      },
      terminate: () => ws.terminate(),
    });

    ws.on('message', (raw) => connection.receive(raw.toString()));
    ws.on('close', () => {
      socketSessions.delete(ws);
      connection.disconnect();
    });
    ws.on('error', () => ws.terminate());
  });

  if (auth) {
    const timer = setInterval(closeEndedSessions, sessionCheckMs);
    server.on('close', () => clearInterval(timer));
  }

  return server;
}
