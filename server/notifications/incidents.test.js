import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createIncidents } from './incidents.js';

let messages;
let receive;

const source = (status, error = null) => receive({ type: 'source.updated', payload: { status, error } });
const created = (id, status) =>
  receive({ type: 'vm.created', payload: { id, name: `name-${id}`, host: 'pve1', status } });
const status = (id, value) => receive({ type: 'vm.updated', payload: { id, changes: { status: value } } });
const task = (overrides) =>
  receive({
    type: 'task.updated',
    payload: { id: 't1', vmId: '1', vmName: 'name-1', action: 'qmstop', status: 'running', error: null, ...overrides },
  });

beforeEach(() => {
  vi.useFakeTimers();
  messages = [];
  receive = createIncidents({ notify: (text) => messages.push(text) }).receive;
  created('1', 'running');
});

afterEach(() => vi.useRealTimers());

describe('a guest that stops', () => {
  beforeEach(() => source('ok'));

  it('is reported once when nobody asked for it, and once when it is back', () => {
    status('1', 'stopped');
    vi.advanceTimersByTime(14_000);
    expect(messages).toEqual([]);

    vi.advanceTimersByTime(120_000);
    expect(messages).toEqual(['🔴 name-1 (pve1) stopped, and there was no command for it in Proxmox']);

    status('1', 'starting');
    status('1', 'running');
    expect(messages.slice(1)).toEqual(['🟢 name-1 (pve1) is running again']);
  });

  it('is not reported when the task arrives with it or a little later', () => {
    status('1', 'stopped');
    task({ status: 'succeeded' });
    vi.advanceTimersByTime(60_000);

    expect(messages).toEqual([]);
  });

  it('is not reported during a backup of several guests', () => {
    task({ vmId: null, vmName: 'pve1', action: 'vzdump' });
    vi.advanceTimersByTime(3_600_000);
    status('1', 'stopped');
    vi.advanceTimersByTime(60_000);

    expect(messages).toEqual([]);
  });

  it('is reported when the only stop command was for another guest or long ago', () => {
    task({ id: 't1', status: 'succeeded' });
    vi.advanceTimersByTime(600_000);
    task({ id: 't2', vmId: '2', status: 'succeeded' });
    status('1', 'stopped');
    vi.advanceTimersByTime(60_000);

    expect(messages).toHaveLength(1);
  });

  it('is not reported when it restarts itself or is removed', () => {
    status('1', 'stopped');
    vi.advanceTimersByTime(5000);
    status('1', 'running');
    status('1', 'stopped');
    receive({ type: 'vm.deleted', payload: { id: '1' } });
    vi.advanceTimersByTime(60_000);

    expect(messages).toEqual([]);
  });

  it('is reported when its node comes back and the guest does not', () => {
    status('1', 'unknown');
    vi.advanceTimersByTime(600_000);
    expect(messages).toEqual([]);

    status('1', 'stopped');
    vi.advanceTimersByTime(60_000);
    expect(messages).toHaveLength(1);
  });
});

describe('a failed task', () => {
  it('is reported once, with its author and reason', () => {
    source('ok');
    task({ action: 'vzstart', initiator: 'anna', status: 'failed', error: 'no space left' });
    task({ action: 'vzstart', initiator: 'anna', status: 'failed', error: 'no space left' });

    expect(messages).toEqual(['⚠️ Start container failed on name-1, started by anna: no space left']);
  });

  it('is not reported when it is older than the dashboard or only a console', () => {
    task({ status: 'failed', error: 'old' });
    source('ok');
    task({ id: 't2', action: 'vncproxy', status: 'failed', error: 'closed' });

    expect(messages).toEqual([]);
  });
});

describe('an outage of Proxmox', () => {
  it('is reported after a minute and when it ends', () => {
    source('ok');
    source('unreachable', 'timeout');
    vi.advanceTimersByTime(50_000);
    source('unreachable', 'refused');
    vi.advanceTimersByTime(600_000);
    source('ok');

    expect(messages).toEqual(['🔴 Proxmox has not answered for 60 seconds: refused', '🟢 Proxmox is answering again']);
  });

  it('is not reported when it is short', () => {
    source('unreachable', 'timeout');
    vi.advanceTimersByTime(30_000);
    source('ok');
    vi.advanceTimersByTime(600_000);

    expect(messages).toEqual([]);
  });
});

describe('a shutdown that fails', () => {
  const shutdown = { id: 't1', action: 'qmshutdown', status: 'failed', error: 'timeout', startedAt: 1000 };
  beforeEach(() => source('ok'));

  it('is reported after a pause', () => {
    task(shutdown);
    expect(messages).toEqual([]);
    vi.advanceTimersByTime(15_000);
    expect(messages).toEqual(['⚠️ Shut down virtual machine failed on name-1: timeout']);
  });

  it('is not reported when a forced stop interrupted it', () => {
    task(shutdown);
    task({ id: 't2', status: 'succeeded', startedAt: 2000 });
    vi.advanceTimersByTime(60_000);
    expect(messages).toEqual([]);
  });

  it('is reported when the forced stop was before it', () => {
    task({ id: 't2', status: 'succeeded', startedAt: 500 });
    task(shutdown);
    vi.advanceTimersByTime(15_000);
    expect(messages).toHaveLength(1);
  });
});
