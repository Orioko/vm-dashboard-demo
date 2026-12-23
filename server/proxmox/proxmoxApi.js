import { parseActionRequest } from '../actionRequest.js';
import { createHub } from '../hub.js';
import { json } from '../response.js';
import { parseSnapshotRequest } from '../snapshotRequest.js';
import { parseVmPath } from '../vmPath.js';
import { createBackups } from './backups.js';
import { diffTasks, diffVms } from './diff.js';
import { createGuestDetails } from './guestDetails.js';
import { isGuest, toTask, toVm, transitionsByVmid, withTransition } from './mapping.js';
import { readSnapshots } from './snapshots.js';
import { toVmDetails } from './vmConfig.js';
import { toMetrics } from './vmMetrics.js';

const TASKS_LIMIT = 200;
const MAX_VMS_PER_ACTION = 100;
const FAST_POLL_MS = 1000;
const FAST_POLL_WINDOW_MS = 30_000;
const STANDALONE_NAME = 'standalone';

// Without `actions` the connection is read-only.
export function createProxmoxApi({ client, pollIntervalMs, actions = null, now = Date.now }) {
  const hub = createHub();
  const details = createGuestDetails(client, now);
  const backups = createBackups(client, now);
  let guestsById = new Map();
  let vms = new Map();
  let tasks = new Map();
  let clusterName = null;
  let source = { status: 'connecting', error: null, lastSuccessAt: null };
  let timer;
  let running = false;
  let lastPoll = Promise.resolve();
  let fastPollUntil = 0;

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
    const transitions = transitionsByVmid(clusterTasks, now());
    const nextVms = new Map(
      guests.map((guest) => [
        guest.id,
        withTransition(
          toVm(guest, {
            clusterName: clusterName ?? STANDALONE_NAME,
            details: details.get(guest.id),
            lastBackup: backups.lastBackupOf(guest.vmid),
          }),
          transitions.get(String(guest.vmid)),
        ),
      ]),
    );
    const guestsByVmid = new Map(guests.map((guest) => [String(guest.vmid), nextVms.get(guest.id)]));
    const nextTasks = new Map(
      clusterTasks.map((task) => [task.upid, toTask(task, guestsByVmid, actions?.initiatorOf(task.upid))]),
    );

    const vmDiff = diffVms(vms, nextVms, now());
    const taskDiff = diffTasks(tasks, nextTasks, TASKS_LIMIT);
    guestsById = new Map(guests.map((guest) => [guest.id, guest]));
    vms = vmDiff.vms;
    tasks = taskDiff.tasks;
    for (const event of [...vmDiff.events, ...taskDiff.events]) hub.emit(event);

    return guests;
  }

  async function runPoll() {
    try {
      if (clusterName === null) await loadClusterName();
      const [resources, clusterTasks] = await Promise.all([
        client.get('/cluster/resources'),
        client.get('/cluster/tasks'),
      ]);
      const guests = apply(resources, clusterTasks);
      setSource('ok');
      void details.refresh(guests);
      void backups.refresh(resources, clusterTasks);
    } catch (error) {
      setSource('unreachable', error.message);
    }
  }

  // One at a time, so that a slow answer never overwrites a newer one.
  function poll() {
    lastPoll = lastPoll.then(runPoll);
    return lastPoll;
  }

  async function pollAndSchedule() {
    clearTimeout(timer);
    await poll();
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(
      pollAndSchedule,
      now() < fastPollUntil ? Math.min(FAST_POLL_MS, pollIntervalMs) : pollIntervalMs,
    );
  }

  async function runAction(user, parse, run) {
    if (!actions) return json(403, { error: 'This dashboard is connected in read-only mode' });
    if (!user) return json(403, { error: 'Sign in to run actions' });

    const request = parse();
    if (request.error) return json(400, { error: request.error });
    if (source.status !== 'ok') return json(503, { error: 'Proxmox is not answering, nothing was changed' });

    let result;
    try {
      const find = (vmId) => ({ guest: guestsById.get(vmId), vm: vms.get(vmId) });
      result = await run(request, find);
    } catch (error) {
      console.error(`Could not write to the audit log: ${error.message}`);
      return json(503, { error: 'The audit log cannot be written, nothing was changed' });
    }

    fastPollUntil = now() + FAST_POLL_WINDOW_MS;
    if (running) void pollAndSchedule();
    return json(202, result);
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

  async function readVm({ vmId, view, range }) {
    const guest = guestsById.get(vmId);
    if (!guest) return json(404, { error: 'VM not found' });

    const path = `/nodes/${guest.node}/${guest.type}/${guest.vmid}`;
    try {
      if (view === 'snapshots') return json(200, await readSnapshots(client, guest));
      if (range) {
        return json(200, { points: toMetrics(await client.get(`${path}/rrddata?timeframe=${range}&cf=AVERAGE`)) });
      }
      return json(200, {
        ...toVmDetails(guest, await client.get(`${path}/config`), now()),
        backups: backups.of(guest.vmid),
        backupScheduled: backups.isScheduled(guest.vmid),
      });
    } catch (error) {
      return json(502, { error: error.message });
    }
  }

  async function handle(method, pathname, body, user = null) {
    if (method === 'GET' && pathname === '/api/vms') {
      const backend = {
        name: clusterName ?? 'Proxmox VE',
        readOnly: !actions,
        simulation: false,
        maxVmsPerAction: MAX_VMS_PER_ACTION,
      };
      return json(200, { items: [...vms.values()], seq: hub.currentSeq(), backend, source });
    }
    const vmPath = method === 'GET' ? parseVmPath(pathname) : null;
    if (vmPath) return readVm(vmPath);
    if (method === 'GET' && pathname === '/api/session') return json(200, { authRequired: false, user: null });
    if (method === 'GET' && pathname === '/api/tasks') {
      return json(200, { items: [...tasks.values()], seq: hub.currentSeq() });
    }
    if (method === 'POST' && pathname === '/api/actions') {
      return runAction(
        user,
        () => parseActionRequest(body, MAX_VMS_PER_ACTION),
        (request, find) => actions.run({ ...request, user: user.name, find }),
      );
    }
    if (method === 'POST' && pathname === '/api/snapshots') {
      return runAction(
        user,
        () => parseSnapshotRequest(body),
        (request, find) => actions.runSnapshot({ request, user: user.name, find }),
      );
    }
    return json(404, { error: 'Not found' });
  }

  return { start, stop, poll, handle, connect: hub.connect };
}
