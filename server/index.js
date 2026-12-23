import { fileURLToPath } from 'node:url';

import { createAuthFromEnv } from './createAuthFromEnv.js';
import { createBackend } from './createBackend.js';
import { createDashboardServer } from './httpServer.js';
import { createNotifications } from './notifications/createNotifications.js';
import { createStaticFiles } from './staticFiles.js';

const PORT = Number(process.env.API_PORT ?? 4000);
const HOST = process.env.HOST ?? '127.0.0.1';

function start() {
  const { api, simulation, allowsActions, description } = createBackend(process.env);
  const auth = createAuthFromEnv(process.env, { host: HOST, simulation, allowsActions });
  const notifications = createNotifications(process.env, { api, simulation });
  const serveStatic = createStaticFiles(fileURLToPath(new URL('../dist', import.meta.url)));

  api.start();
  createDashboardServer({ api, auth, serveStatic }).listen(PORT, HOST, () => {
    console.log(
      `VM Dashboard on http://${HOST}:${PORT}: ${description}, login ${auth ? 'required' : 'off'}, notifications ${notifications}`,
    );
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));

try {
  start();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
