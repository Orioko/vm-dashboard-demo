import { readTelegramConfig } from './config.js';
import { createIncidents } from './incidents.js';
import { createOutbox } from './outbox.js';
import { createTelegram } from './telegram.js';

// Has to be connected before the API starts, to see the first inventory.
export function createNotifications(env, { api, simulation }) {
  const config = readTelegramConfig(env);
  if (!config) return 'off';
  if (simulation) return 'off in the simulation';

  const outbox = createOutbox({ send: createTelegram(config).send });
  const incidents = createIncidents({ notify: outbox.add });
  api.connect({ send: (message) => incidents.receive(JSON.parse(message)), terminate: () => {} });
  return 'to Telegram';
}
