const BYTES_PER_MB = 1024 * 1024;

const GUEST_OS_NAMES = {
  l24: 'Linux 2.4',
  l26: 'Linux',
  win11: 'Windows 11 / 2022 / 2025',
  win10: 'Windows 10 / 2016 / 2019',
  win8: 'Windows 8 / 2012',
  win7: 'Windows 7 / 2008 R2',
  w2k8: 'Windows Vista / 2008',
  wvista: 'Windows Vista / 2008',
  w2k3: 'Windows 2003',
  w2k: 'Windows 2000',
  wxp: 'Windows XP',
  solaris: 'Solaris',
  other: 'Other',
};

const percent = (part, whole) => (whole > 0 ? Math.max(0, Math.min(100, Math.round((part / whole) * 100))) : 0);

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

export const isGuest = (resource) =>
  (resource.type === 'qemu' || resource.type === 'lxc') && Number(resource.template ?? 0) !== 1;

export function guestOsName(type, osType) {
  if (!osType) return null;
  return type === 'lxc' ? `${capitalize(osType)} (LXC)` : (GUEST_OS_NAMES[osType] ?? osType);
}

const PAUSED_STATUSES = new Set(['paused', 'suspended', 'prelaunch']);

function guestStatus({ status, lock }) {
  if (status === 'running') return 'running';
  if (PAUSED_STATUSES.has(status)) return 'paused';
  if (status === 'stopped') return lock === 'suspended' ? 'paused' : 'stopped';
  return 'unknown';
}

export function toVm(resource, { clusterName, details }) {
  const status = guestStatus(resource);
  const running = status === 'running';

  return {
    id: resource.id,
    name: resource.name ?? `${resource.type}-${resource.vmid}`,
    cluster: clusterName,
    host: resource.node,
    ipAddress: running ? (details?.ipAddress ?? null) : null,
    os: details?.os ?? null,
    status,
    cpuUsage: running ? percent(resource.cpu ?? 0, 1) : 0,
    memoryMb: Math.round((resource.maxmem ?? 0) / BYTES_PER_MB),
    memoryUsage: running || status === 'paused' ? percent(resource.mem ?? 0, resource.maxmem ?? 0) : 0,
  };
}

function taskStatus({ endtime, status }) {
  if (!endtime) return 'running';
  return status === 'OK' || status?.startsWith('WARNINGS') ? 'succeeded' : 'failed';
}

export function toTask(task, guestsByVmid) {
  const guest = guestsByVmid.get(String(task.id));
  const status = taskStatus(task);

  return {
    id: task.upid,
    vmId: guest?.id ?? null,
    vmName: guest?.name ?? (task.id || task.node),
    action: task.type,
    status,
    progress: status === 'succeeded' ? 100 : null,
    error: status === 'failed' ? (task.status ?? 'Unknown error') : null,
    startedAt: task.starttime * 1000,
    finishedAt: task.endtime ? task.endtime * 1000 : null,
  };
}
