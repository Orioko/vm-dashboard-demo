import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createProxmoxActions } from './actions.js';
import { createProxmoxClient } from './client.js';
import { createProxmoxApi } from './proxmoxApi.js';
import { guest, startFakeProxmox, task, TOKEN_ID, TOKEN_SECRET } from './testing/fakeProxmox.js';

const ANNA = { name: 'anna', role: 'operator' };
let proxmox;
let client;
let api;
let records;
let audit;

const act = (action, vmIds, user = ANNA) => api.handle('POST', '/api/actions', { action, vmIds }, user);
const vms = async () => (await api.handle('GET', '/api/vms')).body.items;

function connect(recent = []) {
  records = [];
  audit = { recent, write: vi.fn(async (items) => void records.push(...items)) };
  client = createProxmoxClient({ url: proxmox.url, tokenId: TOKEN_ID, tokenSecret: TOKEN_SECRET });
  api = createProxmoxApi({ client, pollIntervalMs: 60_000, actions: createProxmoxActions({ client, audit }) });
}

beforeEach(async () => {
  proxmox = await startFakeProxmox();
  proxmox.state.resources = [
    guest(100),
    guest(101, { status: 'stopped' }),
    guest(102, { status: 'paused' }),
    guest(103, { status: 'stopped', lock: 'suspended' }),
  ];
  connect();
  await api.poll();
});

afterEach(() => {
  client.close();
  proxmox.close();
});

describe('Proxmox actions', () => {
  it('sends the command that fits the state of each guest', async () => {
    await act('start', ['qemu/101', 'qemu/102', 'qemu/103']);
    await act('stop', ['qemu/100']);
    await act('reboot', ['qemu/100']);

    expect(proxmox.state.commands.slice(0, 3).sort()).toEqual(['resume 102', 'start 101', 'start 103']);
    expect(proxmox.state.commands.slice(3)).toEqual(['shutdown 100', 'reboot 100']);
  });

  it('forces a guest to stop, also while it ignores a shutdown', async () => {
    await act('forceStop', ['qemu/100', 'qemu/102']);
    expect(proxmox.state.commands.sort()).toEqual(['stop 100', 'stop 102']);

    proxmox.state.tasks = [task('UPID:1', { type: 'qmshutdown' })];
    await api.poll();
    await act('forceStop', ['qemu/100']);
    expect(proxmox.state.commands.at(-1)).toBe('stop 100 overrule-shutdown=1');
    expect(records.at(-2)).toMatchObject({ event: 'requested', action: 'forceStop', user: 'anna', command: 'stop' });
  });

  it('does not force a guest that is off, hibernated or restarting', async () => {
    proxmox.state.tasks = [task('UPID:1', { type: 'qmreboot' })];
    await api.poll();
    const { body } = await act('forceStop', ['qemu/100', 'qemu/101', 'qemu/103']);

    expect(body.rejected).toHaveLength(3);
    expect(proxmox.state.commands).toEqual([]);
  });

  it('skips guests the action does not fit and sends a repeated id once', async () => {
    const { status, body } = await act('stop', ['qemu/100', 'qemu/100', 'qemu/101', 'qemu/102', 'qemu/999']);

    expect(status).toBe(202);
    expect(body.tasks).toHaveLength(1);
    expect(body.rejected.map(({ vmId }) => vmId)).toEqual(['qemu/101', 'qemu/102', 'qemu/999']);
    expect(proxmox.state.commands).toEqual(['shutdown 100']);
  });

  it('records who asked before sending, and the result afterwards', async () => {
    audit.write.mockImplementationOnce(async (items) => {
      expect(proxmox.state.commands).toEqual([]);
      records.push(...items);
    });
    const { body } = await act('stop', ['qemu/100']);

    expect(records).toMatchObject([
      { event: 'requested', user: 'anna', vmId: 'qemu/100', vmName: 'vm-100', node: 'pve1', command: 'shutdown' },
      { event: 'accepted', user: 'anna', vmId: 'qemu/100', taskId: body.tasks[0].id },
    ]);
    expect(records[0].requestId).toBe(records[1].requestId);
  });

  it('does nothing when the audit log cannot be written', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    audit.write.mockRejectedValue(new Error('disk full'));

    expect((await act('stop', ['qemu/100'])).status).toBe(503);
    expect(proxmox.state.commands).toEqual([]);
    log.mockRestore();
  });

  it('passes on why Proxmox refused', async () => {
    proxmox.state.refuse = 'Permission check failed (/vms/100, VM.PowerMgmt)';
    const { body } = await act('stop', ['qemu/100']);

    expect(body).toEqual({ tasks: [], rejected: [{ vmId: 'qemu/100', reason: proxmox.state.refuse }] });
    expect(records[1]).toMatchObject({ event: 'refused', error: proxmox.state.refuse });
  });

  it('does not call a lost answer a refusal', async () => {
    proxmox.state.refuse = 'drop';
    await act('stop', ['qemu/100']);
    expect(records[1].event).toBe('unknown');
  });

  it('refuses to act without a user, on a bad request or on an outdated inventory', async () => {
    expect((await act('stop', ['qemu/100'], null)).status).toBe(403);
    expect((await act('destroy', ['qemu/100'])).status).toBe(400);
    expect(
      (
        await act(
          'stop',
          Array.from({ length: 101 }, (_, i) => `qemu/${i}`),
        )
      ).status,
    ).toBe(400);

    proxmox.state.failing = true;
    await api.poll();
    expect((await act('stop', ['qemu/100'])).status).toBe(503);
    expect(proxmox.state.commands).toEqual([]);
  });

  it('shows a transitional state while the task runs and refuses to repeat the action', async () => {
    proxmox.state.tasks = [task('UPID:1', { type: 'qmshutdown' })];
    await api.poll();
    expect((await vms())[0].status).toBe('stopping');
    expect((await act('stop', ['qemu/100'])).body.rejected).toHaveLength(1);

    proxmox.state.tasks = [task('UPID:1', { type: 'qmshutdown', endtime: 1_700_000_009, status: 'OK' })];
    await api.poll();
    expect((await vms())[0].status).toBe('running');
  });

  it('does not flash the previous state while the guest list catches up with a finished task', async () => {
    const seconds = Math.floor(Date.now() / 1000);
    const finished = { type: 'qmstart', id: '101', starttime: seconds - 2, endtime: seconds - 1, status: 'OK' };
    const stateOf101 = async () => (await vms()).find((vm) => vm.id === 'qemu/101').status;

    proxmox.state.tasks = [task('UPID:1', finished)];
    await api.poll();
    expect(await stateOf101()).toBe('starting');

    proxmox.state.resources[1] = guest(101);
    await api.poll();
    expect(await stateOf101()).toBe('running');

    proxmox.state.resources[1] = guest(101, { status: 'stopped' });
    proxmox.state.tasks = [task('UPID:1', { ...finished, starttime: seconds - 60, endtime: seconds - 59 })];
    await api.poll();
    expect(await stateOf101()).toBe('stopped');

    proxmox.state.tasks = [task('UPID:1', { ...finished, status: 'start failed' })];
    await api.poll();
    expect(await stateOf101()).toBe('stopped');
  });

  it('names the user who started a task, also after a restart', async () => {
    client.close();
    connect([{ event: 'accepted', user: 'anna', taskId: 'UPID:1' }]);
    proxmox.state.tasks = [task('UPID:1'), task('UPID:2')];
    await api.poll();

    const { items } = (await api.handle('GET', '/api/tasks')).body;
    expect(Object.fromEntries(items.map((item) => [item.id, item.initiator]))).toEqual({
      'UPID:1': 'anna',
      'UPID:2': 'root@pam',
    });
  });
});
