import { parseActionRequest } from './actionRequest.js';
import { createHub } from './hub.js';
import { createInventory } from './inventory.js';
import { createMockSnapshots } from './mockSnapshots.js';
import { mockVmDetails, mockVmMetrics } from './mockVmPage.js';
import { createRandom } from './random.js';
import { json } from './response.js';
import { createSimulation } from './simulation.js';
import { parseSnapshotRequest } from './snapshotRequest.js';
import { parseVmPath } from './vmPath.js';

const TICK_MS = 100;
const TASK_STEP_MS = 500;
const MAX_VMS_PER_ACTION = 1000;
const DROPPED_EVENTS_PER_REQUEST = 25;

const SNAPSHOT_TASKS = { create: 'qmsnapshot', delete: 'qmdelsnapshot', rollback: 'qmrollback' };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BACKEND = { name: 'Demo inventory', readOnly: false, simulation: true, maxVmsPerAction: MAX_VMS_PER_ACTION };
const SOURCE = { status: 'ok', error: null, lastSuccessAt: null };

export function createMockApi({ vmCount, eventsPerSecond, snapshotDelayMs, failureChance, seed = 42 }) {
  const random = createRandom(seed);
  const vms = createInventory(vmCount, random);
  const hub = createHub();
  const timers = [];

  const simulation = createSimulation({ vms, random, emit: hub.emit, failureChance });

  const snapshots = createMockSnapshots();

  function runSnapshot(request, user) {
    const vm = vms.get(request.vmId);
    const reason = !vm
      ? 'VM not found'
      : simulation.isLocked(vm.id)
        ? 'VM is locked by a snapshot task'
        : snapshots.refusal(vm, request);
    if (reason) return { tasks: [], rejected: [{ vmId: request.vmId, reason }] };

    const task = simulation.startJob(vm.id, SNAPSHOT_TASKS[request.operation], user?.name ?? null, () => {
      snapshots.apply(vm, request);
      if (request.operation === 'rollback') return request.start ? 'running' : 'stopped';
    });
    return { tasks: [task], rejected: [] };
  }

  function start() {
    const eventsPerTick = Math.round((eventsPerSecond * TICK_MS) / 1000);
    timers.push(setInterval(() => simulation.tick(eventsPerTick), TICK_MS));
    timers.push(setInterval(() => simulation.stepTasks(), TASK_STEP_MS));
  }

  function stop() {
    for (const timer of timers) clearInterval(timer);
    timers.length = 0;
  }

  async function handle(method, pathname, body, user = null) {
    if (method === 'GET' && pathname === '/api/vms') {
      const items = [...vms.values()].map((vm) => ({ ...vm }));
      const snapshot = { items, seq: hub.currentSeq(), backend: BACKEND, source: SOURCE };
      await sleep(snapshotDelayMs);
      return json(200, snapshot);
    }

    const vmPath = method === 'GET' ? parseVmPath(pathname) : null;
    if (vmPath) {
      const vm = vms.get(vmPath.vmId);
      if (!vm) return json(404, { error: 'VM not found' });
      if (vmPath.view === 'snapshots') return json(200, snapshots.list(vm));
      return json(200, vmPath.range ? { points: mockVmMetrics(vm, vmPath.range) } : mockVmDetails(vm));
    }

    if (method === 'GET' && pathname === '/api/session') return json(200, { authRequired: false, user: null });

    if (method === 'GET' && pathname === '/api/tasks') {
      return json(200, { items: simulation.listTasks(), seq: hub.currentSeq() });
    }

    if (method === 'POST' && pathname === '/api/actions') {
      const { action, vmIds, error } = parseActionRequest(body, MAX_VMS_PER_ACTION);
      if (error) return json(400, { error });
      return json(202, simulation.startTasks(vmIds, action, user?.name ?? null));
    }

    if (method === 'POST' && pathname === '/api/snapshots') {
      const request = parseSnapshotRequest(body);
      if (request.error) return json(400, { error: request.error });
      return json(202, runSnapshot(request, user));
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
