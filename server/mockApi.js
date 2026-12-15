import { createInventory } from './inventory.js';
import { createRandom } from './random.js';
import { createSimulation } from './simulation.js';

const TICK_MS = 100;
const TASK_STEP_MS = 500;
const MAX_VMS_PER_ACTION = 1000;
const DROPPED_EVENTS_PER_REQUEST = 25;
const ACTIONS = new Set(['start', 'stop', 'reboot']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const json = (status, body) => ({ status, body });

export function createMockApi({ vmCount, eventsPerSecond, snapshotDelayMs, seed = 42 }) {
  const random = createRandom(seed);
  const vms = createInventory(vmCount, random);
  const clients = new Set();
  const timers = [];
  let seq = 0;
  let eventsToDrop = 0;

  function emit(event) {
    const message = JSON.stringify({ ...event, seq: ++seq });

    if (eventsToDrop > 0) {
      eventsToDrop -= 1;
      return;
    }

    for (const client of clients) {
      if (!client.stalled) client.send(message);
    }
  }

  const simulation = createSimulation({ vms, random, emit });

  function start() {
    const eventsPerTick = Math.round((eventsPerSecond * TICK_MS) / 1000);
    timers.push(setInterval(() => simulation.tick(eventsPerTick), TICK_MS));
    timers.push(setInterval(() => simulation.stepTasks(), TASK_STEP_MS));
  }

  function stop() {
    for (const timer of timers) clearInterval(timer);
    timers.length = 0;
  }

  async function handle(method, pathname, body) {
    if (method === 'GET' && pathname === '/api/vms') {
      const snapshot = { items: [...vms.values()].map((vm) => ({ ...vm })), seq };
      await sleep(snapshotDelayMs);
      return json(200, snapshot);
    }

    if (method === 'GET' && pathname === '/api/tasks') {
      return json(200, { items: simulation.listTasks(), seq });
    }

    if (method === 'POST' && pathname === '/api/actions') {
      const valid = body && ACTIONS.has(body.action) && Array.isArray(body.vmIds) && body.vmIds.length > 0;
      if (!valid) {
        return json(400, { error: 'Expected { "action": "start" | "stop" | "reboot", "vmIds": string[] }' });
      }
      if (body.vmIds.length > MAX_VMS_PER_ACTION) {
        return json(400, { error: `At most ${MAX_VMS_PER_ACTION} VMs per action` });
      }
      return json(202, simulation.startTasks(body.vmIds, body.action));
    }

    if (method === 'POST' && pathname === '/api/debug/drop-connections') {
      const dropped = clients.size;
      for (const client of [...clients]) client.terminate();
      clients.clear();
      return json(200, { dropped });
    }

    if (method === 'POST' && pathname === '/api/debug/stall-connections') {
      for (const client of clients) client.stalled = true;
      return json(200, { stalled: clients.size });
    }

    if (method === 'POST' && pathname === '/api/debug/drop-events') {
      eventsToDrop += DROPPED_EVENTS_PER_REQUEST;
      return json(200, { dropping: eventsToDrop });
    }

    return json(404, { error: 'Not found' });
  }

  function connect({ send, terminate }) {
    const client = { send, terminate, stalled: false };
    clients.add(client);

    return {
      receive(raw) {
        if (client.stalled) return;

        let message;
        try {
          message = JSON.parse(raw);
        } catch {
          return;
        }

        if (message.type === 'ping') send(JSON.stringify({ type: 'pong' }));
      },
      disconnect() {
        clients.delete(client);
      },
    };
  }

  return { start, stop, handle, connect };
}
