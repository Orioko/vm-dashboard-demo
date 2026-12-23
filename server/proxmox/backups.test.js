import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createProxmoxClient } from './client.js';
import { hasPrivilege } from './permissions.js';
import { createProxmoxApi } from './proxmoxApi.js';
import { guest, startFakeProxmox, task, TOKEN_ID, TOKEN_SECRET } from './testing/fakeProxmox.js';

const LIST = '/nodes/pve1/storage/local/content?content=backup';
const RIGHTS = { '/': { 'Datastore.AllocateSpace': 1, 'VM.Backup': 1 } };
const storage = (overrides) => ({
  id: 'storage/pve1/local',
  type: 'storage',
  node: 'pve1',
  storage: 'local',
  content: 'iso,backup',
  shared: 0,
  status: 'available',
  ...overrides,
});
const file = (vmid, ctime, overrides) => ({
  volid: `local:backup/${vmid}-${ctime}`,
  vmid,
  ctime,
  size: 5,
  ...overrides,
});

let proxmox;
let client;
let api;
let clock;

const lastBackups = async () => (await api.handle('GET', '/api/vms')).body.items.map(({ lastBackup }) => lastBackup);
const details = async (id) => (await api.handle('GET', `/api/vms/qemu%2F${id}/details`)).body;

// The backups are read next to a poll and show up in the following one.
async function expectBackups(expected) {
  await vi.waitFor(async () => {
    await api.poll();
    expect(await lastBackups()).toEqual(expected);
  });
}

beforeEach(async () => {
  proxmox = await startFakeProxmox();
  clock = Date.now();
  client = createProxmoxClient({ url: proxmox.url, tokenId: TOKEN_ID, tokenSecret: TOKEN_SECRET });
  api = createProxmoxApi({ client, pollIntervalMs: 60_000, now: () => clock });
  proxmox.state.resources = [guest(100), guest(101), storage()];
  Object.assign(proxmox.state.responses, {
    '/access/permissions': RIGHTS,
    '/cluster/backup-info/not-backed-up': [{ vmid: 101 }],
    [LIST]: [file(100, 1000), file(100, 3000, { protected: 1 }), file(999, 9000)],
  });
});

afterEach(() => {
  client.close();
  proxmox.close();
});

describe('backups', () => {
  it('shows the newest backup and guests without any', async () => {
    await expectBackups([3_000_000, 'never']);

    const { backups, backupScheduled } = await details(100);
    expect(backups).toEqual([
      { storage: 'local', createdAt: 3_000_000, sizeBytes: 5, protected: true },
      { storage: 'local', createdAt: 1_000_000, sizeBytes: 5, protected: false },
    ]);
    expect(backupScheduled).toBe(true);
    proxmox.state.responses['/nodes/pve1/qemu/101/config'] = {};
    expect(await details(101)).toMatchObject({ backups: [], backupScheduled: false });
  });

  it('does not claim that a guest has no backups when the token cannot see them', async () => {
    proxmox.state.responses['/access/permissions'] = { '/': { 'Datastore.Audit': 1, 'VM.Audit': 1 } };
    proxmox.state.responses[LIST] = [];
    const listed = vi.spyOn(client, 'get');
    await api.poll();
    await vi.waitFor(() => expect(listed).toHaveBeenCalledWith(LIST, expect.anything()));
    await api.poll();

    expect(await lastBackups()).toEqual(['unknown', 'unknown']);
    expect(await details(100)).toMatchObject({ backups: null, backupScheduled: true });
  });

  it('does not claim it either while one of the storages cannot be read', async () => {
    proxmox.state.resources.push(storage({ storage: 'nas', shared: 1, status: 'unknown' }));
    await expectBackups([3_000_000, 'unknown']);
  });

  it('reads a shared storage once', async () => {
    const nas = '/nodes/pve2/storage/nas/content?content=backup';
    const get = vi.spyOn(client, 'get');
    proxmox.state.resources.push(
      storage({ storage: 'nas', shared: 1, status: 'unknown' }),
      storage({ storage: 'nas', shared: 1, node: 'pve2' }),
      storage({ storage: 'nas', shared: 1, node: 'pve3' }),
    );
    proxmox.state.responses[nas] = [file(101, 4000)];

    await expectBackups([3_000_000, 4_000_000]);
    expect(get.mock.calls.filter(([path]) => path.includes('/storage/nas/'))).toHaveLength(1);
  });

  it('looks again as soon as a backup finishes, otherwise only now and then', async () => {
    await expectBackups([3_000_000, 'never']);
    proxmox.state.responses[LIST] = [file(100, 3000), file(101, 5000)];
    const get = vi.spyOn(client, 'get');
    await api.poll();
    await api.poll();
    expect(get.mock.calls.some(([path]) => path === LIST)).toBe(false);

    proxmox.state.tasks = [task('UPID:1', { type: 'vzdump', id: '', endtime: 1_700_000_009, status: 'OK' })];
    await expectBackups([3_000_000, 5_000_000]);

    proxmox.state.responses[LIST] = [];
    clock += 11 * 60_000;
    await expectBackups(['never', 'never']);
  });

  it('keeps the last known backups when a storage stops answering', async () => {
    await expectBackups([3_000_000, 'never']);
    delete proxmox.state.responses[LIST];
    clock += 11 * 60_000;
    await api.poll();
    await api.poll();
    expect((await lastBackups())[0]).toBe(3_000_000);
  });
});

describe('hasPrivilege', () => {
  const permissions = { '/': { A: 1, B: 0 }, '/vms': { A: 1 }, '/vms/100': { C: 0 } };

  it('uses the closest path, and inherits only rights that propagate', () => {
    expect(hasPrivilege(permissions, '/vms/101', 'A')).toBe(true);
    expect(hasPrivilege(permissions, '/vms/100', 'A')).toBe(false);
    expect(hasPrivilege(permissions, '/vms/100', 'C')).toBe(true);
    expect(hasPrivilege(permissions, '/storage/local', 'A')).toBe(true);
    expect(hasPrivilege(permissions, '/storage/local', 'B')).toBe(false);
  });
});
