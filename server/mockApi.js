import { createHub } from './hub.js';
import { createInventory } from './inventory.js';
import { createRandom } from './random.js';
import { json } from './response.js';
import { createSimulation } from './simulation.js';

const TICK_MS = 100;
const TASK_STEP_MS = 500;
const MAX_VMS_PER_ACTION = 1000;
const DROPPED_EVENTS_PER_REQUEST = 25;
const ACTIONS = new Set(['start', 'stop', 'reboot']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BACKEND = { name: 'Demo inventory', readOnly: false, simulation: true };
const SOURCE = { status: 'ok', error: null, lastSuccessAt: null };

export function createMockApi({ vmCount, eventsPerSecond, snapshotDelayMs, seed = 42 }) {
  const random = createRandom(seed);
  const vms = createInventory(vmCount, random);
  const hub = createHub();
  const timers = [];

  const simulation = createSimulation({ vms, random, emit: hub.emit });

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
      const items = [...vms.values()].map((vm) => ({ ...vm }));
      const snapshot = { items, seq: hub.currentSeq(), backend: BACKEND, source: SOURCE };
      await sleep(snapshotDelayMs);
      return json(200, snapshot);
    }

    if (method === 'GET' && pathname === '/api/session') return json(200, { authRequired: false, user: null });

    if (method === 'GET' && pathname === '/api/tasks') {
      return json(200, { items: simulation.listTasks(), seq: hub.currentSeq() });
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
      return json(200, { dropped: hub.dropConnections() });
    }

    if (method === 'POST' && pathname === '/api/debug/stall-connections') {
      return json(200, { stalled: hub.stallConnections() });
    }

    if (method === 'POST' && pathname === '/api/debug/drop-events') {
      return json(200, { dropping: hub.dropEvents(DROPPED_EVENTS_PER_REQUEST) });
    }

    return json(404, { error: 'Not found' });
  }

  return { start, stop, handle, connect: hub.connect };
}
