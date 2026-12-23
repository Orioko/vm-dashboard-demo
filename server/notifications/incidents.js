import taskNames from '../taskNames.json' with { type: 'json' };

const EXPECTED_STOP_TASKS = new Set([
  ...['qmshutdown', 'qmstop', 'qmreboot', 'qmsuspend', 'qmigrate', 'qmdestroy', 'qmrollback', 'qmrestore'],
  ...['vzshutdown', 'vzstop', 'vzreboot', 'vzsuspend', 'vzmigrate', 'vzdestroy', 'vzrollback', 'vzrestore'],
  // A backup in stop mode shuts the guest down.
  'vzdump',
]);
// They end with an error whenever a console window is closed or never opened.
const CONSOLE_TASKS = new Set(['vncproxy', 'vncshell', 'termproxy', 'spiceproxy', 'spiceshell']);

const SHUTDOWN_TASKS = new Set(['qmshutdown', 'vzshutdown']);
const FORCED_STOP_TASKS = new Set(['qmstop', 'vzstop']);

const TASK_MEMORY_MS = 120_000;
const MAX_ERROR_LENGTH = 150;

const shorten = (text) => (text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}…` : text);

// Turns the stream of inventory events into messages about things that went wrong, one per incident.
export function createIncidents({ notify, stopGraceMs = 15_000, outageGraceMs = 60_000, now = Date.now }) {
  const vms = new Map();
  const stopTasks = new Map();
  const suspects = new Map();
  const reportedStops = new Set();
  const reportedTasks = new Set();
  let ready = false;
  let outage = null;

  function isExpectedStop(vmId, stoppedAt) {
    return [...stopTasks.values()].some(
      (task) =>
        (task.vmId === vmId || task.vmId === null) && (task.running || task.lastSeenAt >= stoppedAt - TASK_MEMORY_MS),
    );
  }

  function clearSuspect(vmId) {
    clearTimeout(suspects.get(vmId));
    suspects.delete(vmId);
  }

  // Waiting lets the task log catch up and a guest that restarts itself come back.
  function suspectStop(vmId) {
    const stoppedAt = now();
    clearSuspect(vmId);
    suspects.set(
      vmId,
      setTimeout(() => {
        suspects.delete(vmId);
        if (isExpectedStop(vmId, stoppedAt)) return;
        const { name, host } = vms.get(vmId);
        reportedStops.add(vmId);
        notify(`🔴 ${name} (${host}) stopped, and there was no command for it in Proxmox`);
      }, stopGraceMs),
    );
  }

  function onVm(id, changes) {
    const previous = vms.get(id);
    const vm = { ...previous, ...changes };
    // While a node is offline its guests are unknown: what matters is how they were before and are after.
    if (vm.status === 'unknown' && previous) vm.status = previous.status;
    vms.set(id, vm);
    if (!ready || !previous || previous.status === vm.status) return;

    if (vm.status !== 'stopped') clearSuspect(id);
    if (vm.status === 'stopped' && (previous.status === 'running' || previous.status === 'paused')) suspectStop(id);
    if (vm.status === 'running' && reportedStops.delete(id)) notify(`🟢 ${vm.name} (${vm.host}) is running again`);
  }

  function onVmDeleted(id) {
    clearSuspect(id);
    reportedStops.delete(id);
    vms.delete(id);
  }

  function rememberStopTask(task) {
    const running = task.status === 'running';
    if (!EXPECTED_STOP_TASKS.has(task.action) || (!ready && !running)) return;

    for (const [id, known] of stopTasks) {
      if (!known.running && known.lastSeenAt < now() - 2 * TASK_MEMORY_MS) stopTasks.delete(id);
    }
    // Only a backup covers guests it does not name.
    if (task.vmId === null && task.action !== 'vzdump') return;
    stopTasks.set(task.id, {
      vmId: task.vmId,
      action: task.action,
      startedAt: task.startedAt,
      running,
      lastSeenAt: now(),
    });
  }

  const isOverruled = (shutdown) =>
    [...stopTasks.values()].some(
      (task) =>
        FORCED_STOP_TASKS.has(task.action) && task.vmId === shutdown.vmId && task.startedAt >= shutdown.startedAt,
    );

  function reportTask(task) {
    const author = task.initiator ? `, started by ${task.initiator}` : '';
    notify(`⚠️ ${taskNames[task.action] ?? task.action} failed on ${task.vmName}${author}: ${shorten(task.error)}`);
  }

  function onTask(task) {
    rememberStopTask(task);
    if (!ready || task.status !== 'failed' || CONSOLE_TASKS.has(task.action) || reportedTasks.has(task.id)) return;

    reportedTasks.add(task.id);
    if (!SHUTDOWN_TASKS.has(task.action)) return reportTask(task);
    // A forced stop ends the shutdown with an error, and may show up in the task log after it.
    setTimeout(() => {
      if (!isOverruled(task)) reportTask(task);
    }, stopGraceMs);
  }

  function onSource({ status, error }) {
    if (status === 'ok') {
      ready = true;
      if (outage?.reported) notify('🟢 Proxmox is answering again');
      clearTimeout(outage?.timer);
      outage = null;
      return;
    }
    if (status !== 'unreachable') return;
    if (outage) {
      outage.error = error;
      return;
    }

    outage = { error, reported: false };
    outage.timer = setTimeout(() => {
      outage.reported = true;
      const seconds = Math.round(outageGraceMs / 1000);
      notify(`🔴 Proxmox has not answered for ${seconds} seconds: ${shorten(outage.error)}`);
    }, outageGraceMs);
  }

  function receive({ type, payload }) {
    if (type === 'vm.created') onVm(payload.id, payload);
    else if (type === 'vm.updated') onVm(payload.id, payload.changes);
    else if (type === 'vm.deleted') onVmDeleted(payload.id);
    else if (type === 'task.updated') onTask(payload);
    else if (type === 'source.updated') onSource(payload);
  }

  return { receive };
}
