import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createProxmoxActions } from './actions.js';
import { createProxmoxClient } from './client.js';
import { createProxmoxApi } from './proxmoxApi.js';
import { guest, startFakeProxmox, TOKEN_ID, TOKEN_SECRET } from './testing/fakeProxmox.js';

const ANNA = { name: 'anna', role: 'operator' };
const PATH = '/nodes/pve1/qemu/100';
let proxmox;
let client;
let api;
let records;

const run = (request, user = ANNA) => api.handle('POST', '/api/snapshots', { vmId: 'qemu/100', ...request }, user);
const list = async () => (await api.handle('GET', '/api/vms/qemu%2F100/snapshots')).body;

beforeEach(async () => {
  proxmox = await startFakeProxmox();
  records = [];
  const audit = { recent: [], write: async (items) => void records.push(...items) };
  client = createProxmoxClient({ url: proxmox.url, tokenId: TOKEN_ID, tokenSecret: TOKEN_SECRET });
  api = createProxmoxApi({ client, pollIntervalMs: 60_000, actions: createProxmoxActions({ client, audit }) });
  proxmox.state.resources = [guest(100), guest(101, { status: 'stopped' })];
  Object.assign(proxmox.state.responses, {
    [`${PATH}/snapshot`]: [
      { name: 'old', snaptime: 1000, description: '' },
      { name: 'new', snaptime: 2000, description: 'why\n', vmstate: 1, parent: 'old' },
      { name: 'current', parent: 'old', description: 'You are here!' },
    ],
    [`${PATH}/feature?feature=snapshot`]: { hasFeature: 1 },
    '/access/permissions': { '/vms': { 'VM.Snapshot': 1 } },
  });
  await api.poll();
});

afterEach(() => {
  client.close();
  proxmox.close();
});

describe('snapshots', () => {
  it('lists them newest first and marks the one the machine is based on', async () => {
    expect(await list()).toEqual({
      items: [
        { name: 'new', description: 'why', createdAt: 2_000_000, withMemory: true, current: false },
        { name: 'old', description: null, createdAt: 1_000_000, withMemory: false, current: true },
      ],
      supported: true,
      permitted: true,
    });
  });

  it('says when the storage or the token does not allow them', async () => {
    proxmox.state.responses[`${PATH}/feature?feature=snapshot`] = { hasFeature: 0 };
    proxmox.state.responses['/access/permissions'] = { '/': { 'VM.Audit': 1 } };
    expect(await list()).toMatchObject({ supported: false, permitted: false });
  });

  it('sends the commands', async () => {
    await run({ operation: 'create', name: 'before-fix', description: ' a & b ', withMemory: true });
    await run({ operation: 'rollback', name: 'old', start: true });
    await run({ operation: 'rollback', name: 'old' });
    await run({ operation: 'delete', name: 'old' });
    await run({ operation: 'create', name: 'off', vmId: 'qemu/101', withMemory: true });

    expect(proxmox.state.commands).toEqual([
      'snapshot 100 snapname=before-fix&description=a+%26+b&vmstate=1',
      'snapshot/old/rollback 100 start=1',
      'snapshot/old/rollback 100',
      'DELETE snapshot/old 100',
      'snapshot 101 snapname=off',
    ]);
  });

  it('records who rolled back to what', async () => {
    const { status, body } = await run({ operation: 'rollback', name: 'old' });
    expect(status).toBe(202);
    expect(body.tasks[0]).toMatchObject({ vmId: 'qemu/100', initiator: 'anna', status: 'running' });
    expect(records).toMatchObject([
      { event: 'requested', user: 'anna', action: 'rollbackSnapshot', vmId: 'qemu/100', snapshot: 'old' },
      { event: 'accepted', user: 'anna', taskId: body.tasks[0].id },
    ]);
  });

  it('refuses bad names, unknown guests and requests without a user', async () => {
    for (const name of ['x', '1st', 'current', 'a/../b', 'a b', 'a'.repeat(41), undefined]) {
      expect((await run({ operation: 'rollback', name })).status).toBe(400);
    }
    expect((await run({ operation: 'erase', name: 'old' })).status).toBe(400);
    expect((await run({ operation: 'delete', name: 'old' }, null)).status).toBe(403);
    expect((await run({ operation: 'delete', name: 'old', vmId: 'qemu/9' })).body.rejected).toHaveLength(1);
    expect(proxmox.state.commands).toEqual([]);
  });

  it('is off on a read-only connection', async () => {
    const readOnly = createProxmoxApi({ client, pollIntervalMs: 60_000 });
    const request = { operation: 'delete', vmId: 'qemu/100', name: 'old' };
    expect((await readOnly.handle('POST', '/api/snapshots', request, ANNA)).status).toBe(403);
  });
});
