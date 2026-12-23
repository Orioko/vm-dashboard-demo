import { canSeeBackups } from './permissions.js';

const REFRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000;
const LIST_TIMEOUT_MS = 60_000;
const CONCURRENCY = 4;
const BACKUP_TASKS = new Set(['vzdump', 'imgdel']);

const keepsBackups = ({ type, content }) => type === 'storage' && (content ?? '').split(',').includes('backup');

const toBackup = (storage, { ctime, size, protected: isProtected }) => ({
  storage,
  createdAt: ctime * 1000,
  sizeBytes: size ?? null,
  protected: Boolean(Number(isProtected ?? 0)),
});

// A shared storage shows the same files on every node, so one node that can reach it is enough.
function pickStorages(resources) {
  const picked = new Map();
  for (const resource of resources.filter(keepsBackups)) {
    const key = Number(resource.shared) === 1 ? resource.storage : `${resource.node}/${resource.storage}`;
    if (picked.get(key)?.status !== 'available') picked.set(key, resource);
  }
  return picked;
}

const latestBackupTask = (tasks) =>
  tasks
    .filter(({ type, endtime }) => BACKUP_TASKS.has(type) && endtime)
    .reduce((latest, { endtime }) => Math.max(latest, endtime), 0);

export function createBackups(client, now = Date.now) {
  // Files per storage; null while a storage has not been read.
  const listings = new Map();
  let permissions = null;
  let unscheduled = null;
  let refreshing = false;
  let nextRefreshAt = 0;
  let seenTaskAt = 0;

  async function list({ node, storage, status }) {
    if (status !== 'available') return null;
    const options = { timeoutMs: LIST_TIMEOUT_MS };
    return client.get(`/nodes/${node}/storage/${storage}/content?content=backup`, options).catch(() => null);
  }

  async function load(storages) {
    for (const key of listings.keys()) if (!storages.has(key)) listings.delete(key);

    const queue = [...storages];
    let complete = true;
    const work = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const [key, resource] = item;
        const files = await list(resource);
        if (!files) complete = false;
        listings.set(key, { storage: resource.storage, files: files ?? listings.get(key)?.files ?? null });
      }
    };
    const [granted, notInJobs] = await Promise.all([
      client.get('/access/permissions').catch(() => null),
      client.get('/cluster/backup-info/not-backed-up').catch(() => null),
      ...Array.from({ length: CONCURRENCY }, work),
    ]);

    permissions = granted ?? permissions;
    unscheduled = notInJobs && new Set(notInJobs.map(({ vmid }) => Number(vmid)));
    return complete && granted !== null;
  }

  async function refresh(resources, tasks) {
    const taskAt = latestBackupTask(tasks);
    if (refreshing || (now() < nextRefreshAt && taskAt <= seenTaskAt)) return;
    refreshing = true;
    seenTaskAt = Math.max(seenTaskAt, taskAt);
    try {
      const complete = await load(pickStorages(resources));
      nextRefreshAt = now() + (complete ? REFRESH_MS : RETRY_MS);
    } finally {
      refreshing = false;
    }
  }

  // Newest first. Null means that some backups may be hidden or unread, so their absence proves nothing.
  function of(vmid) {
    if (!permissions || listings.size === 0) return null;

    const found = [];
    let complete = true;
    for (const { storage, files } of listings.values()) {
      if (!files || !canSeeBackups(permissions, storage, vmid)) complete = false;
      for (const file of files ?? []) if (Number(file.vmid) === vmid && file.ctime) found.push(toBackup(storage, file));
    }
    if (found.length === 0 && !complete) return null;
    return found.sort((a, b) => b.createdAt - a.createdAt);
  }

  function lastBackupOf(vmid) {
    const backups = of(vmid);
    if (!backups) return 'unknown';
    return backups[0]?.createdAt ?? 'never';
  }

  return {
    refresh,
    of,
    lastBackupOf,
    isScheduled: (vmid) => (unscheduled ? !unscheduled.has(vmid) : null),
  };
}
