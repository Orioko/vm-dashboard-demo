import { createHub } from '../hub.js';
import { json } from '../response.js';
import { diffTasks, diffVms } from './diff.js';
import { createGuestDetails } from './guestDetails.js';
import { isGuest, toTask, toVm } from './mapping.js';

const TASKS_LIMIT = 200;
const STANDALONE_NAME = 'standalone';

export function createProxmoxApi({ client, pollIntervalMs, now = Date.now }) {
  const hub = createHub();
  const details = createGuestDetails(client, now);
  let vms = new Map();
  let tasks = new Map();
  let clusterName = null;
  let source = { status: 'connecting', error: null, lastSuccessAt: null };
  let timer;
  let running = false;

  function setSource(status, error = null) {
    const changed = source.status !== status || source.error !== error;
    source = { status, error, lastSuccessAt: status === 'ok' ? now() : source.lastSuccessAt };
    if (changed) hub.emit({ type: 'source.updated', payload: source });
  }

  async function loadClusterName() {
    const entries = await client.get('/cluster/status').catch(() => null);
    if (entries) clusterName = entries.find((entry) => entry.type === 'cluster')?.name ?? STANDALONE_NAME;
  }

  function apply(resources, clusterTasks) {
    const guests = resources.filter(isGuest);
    const nextVms = new Map(
      guests.map((guest) => [
        guest.id,
        toVm(guest, { clusterName: clusterName ?? STANDALONE_NAME, details: details.get(guest.id) }),
      ]),
    );
    const guestsByVmid = new Map(guests.map((guest) => [String(guest.vmid), nextVms.get(guest.id)]));
    const nextTasks = new Map(clusterTasks.map((task) => [task.upid, toTask(task, guestsByVmid)]));

    const vmDiff = diffVms(vms, nextVms, now());
    const taskDiff = diffTasks(tasks, nextTasks, TASKS_LIMIT);
    vms = vmDiff.vms;
    tasks = taskDiff.tasks;
    for (const event of [...vmDiff.events, ...taskDiff.events]) hub.emit(event);

    return guests;
  }

  async function poll() {
    try {
      if (clusterName === null) await loadClusterName();
      const [resources, clusterTasks] = await Promise.all([
        client.get('/cluster/resources'),
        client.get('/cluster/tasks'),
      ]);
      const guests = apply(resources, clusterTasks);
      setSource('ok');
      void details.refresh(guests);
    } catch (error) {
      setSource('unreachable', error.message);
    }
  }

  async function pollAndSchedule() {
    await poll();
    if (running) timer = setTimeout(pollAndSchedule, pollIntervalMs);
  }

  function start() {
    if (running) return;
    running = true;
    void pollAndSchedule();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
  }

  async function handle(method, pathname) {
    if (method === 'GET' && pathname === '/api/vms') {
      const backend = { name: clusterName ?? 'Proxmox VE', readOnly: true, simulation: false };
      return json(200, { items: [...vms.values()], seq: hub.currentSeq(), backend, source });
    }
    if (method === 'GET' && pathname === '/api/session') return json(200, { authRequired: false, user: null });
    if (method === 'GET' && pathname === '/api/tasks') {
      return json(200, { items: [...tasks.values()], seq: hub.currentSeq() });
    }
    if (method === 'POST' && pathname === '/api/actions') {
      return json(403, { error: 'This dashboard is connected in read-only mode' });
    }
    return json(404, { error: 'Not found' });
  }

  return { start, stop, poll, handle, connect: hub.connect };
}
