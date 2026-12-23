import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createProxmoxClient } from './client.js';
import { createProxmoxApi } from './proxmoxApi.js';
import { guest, startFakeProxmox, task, TOKEN_ID, TOKEN_SECRET } from './testing/fakeProxmox.js';

let proxmox;
let client;
let api;
let events;

function connect(tokenSecret = TOKEN_SECRET) {
  client = createProxmoxClient({ url: proxmox.url, tokenId: TOKEN_ID, tokenSecret });
  api = createProxmoxApi({ client, pollIntervalMs: 60_000 });
  events = [];
  api.connect({ send: (message) => events.push(JSON.parse(message)), terminate: () => {} });
}

const snapshot = async () => (await api.handle('GET', '/api/vms')).body;
const tasks = async () => (await api.handle('GET', '/api/tasks')).body.items;

beforeEach(async () => {
  proxmox = await startFakeProxmox();
  connect();
});

afterEach(() => {
  client.close();
  proxmox.close();
});

describe('Proxmox backend', () => {
  it('serves guests as a snapshot and skips nodes and templates', async () => {
    proxmox.state.resources.push(guest(900, { template: 1 }));
    await api.poll();

    const { items, backend, source } = await snapshot();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'qemu/100', cluster: 'lab', cpuUsage: 25, memoryUsage: 25, memoryMb: 8192 });
    expect(backend).toEqual({ name: 'lab', readOnly: true, simulation: false, maxVmsPerAction: 100 });
    expect(source.status).toBe('ok');
  });

  it('adds the guest OS and IP address once they are loaded', async () => {
    await vi.waitFor(async () => {
      await api.poll();
      expect((await snapshot()).items[0]).toMatchObject({ os: 'Linux', ipAddress: '192.168.1.10' });
    });
  });

  it('streams only what changed, with consecutive sequence numbers', async () => {
    await api.poll();
    await vi.waitFor(async () => {
      await api.poll();
      expect((await snapshot()).items[0].os).toBe('Linux');
    });
    events.length = 0;

    proxmox.state.resources = [guest(100, { cpu: 0.5 }), guest(101)];
    await api.poll();
    proxmox.state.resources = [guest(100, { cpu: 0.5 })];
    await api.poll();

    expect(events.map((event) => event.type)).toEqual(['vm.updated', 'vm.created', 'vm.deleted']);
    expect(events[0].payload.changes).toEqual({ cpuUsage: 50, updatedAt: expect.any(Number) });
    expect(events[2].seq - events[0].seq).toBe(2);
    expect((await snapshot()).seq).toBe(events[2].seq);
  });

  it('streams tags only when they change', async () => {
    const poll = async (tags) => {
      proxmox.state.resources = [guest(100, { tags })];
      await api.poll();
    };
    await poll('prod;web');
    await vi.waitFor(async () => {
      await poll('prod;web');
      expect((await snapshot()).items[0].os).toBe('Linux');
    });
    events.length = 0;

    await poll('prod;web');
    expect(events).toEqual([]);
    await poll('prod');
    expect(events[0].payload.changes).toEqual({ tags: ['prod'], updatedAt: expect.any(Number) });
  });

  it('keeps the last inventory and reports the source when Proxmox stops answering', async () => {
    await api.poll();
    proxmox.state.failing = true;
    await api.poll();
    await api.poll();

    const { items, source } = await snapshot();
    expect(items).toHaveLength(1);
    expect(source).toMatchObject({ status: 'unreachable', error: 'Proxmox answered with HTTP 503' });
    expect(source.lastSuccessAt).toEqual(expect.any(Number));
    expect(events.filter((event) => event.type === 'source.updated')).toHaveLength(2);

    proxmox.state.failing = false;
    await api.poll();
    expect((await snapshot()).source).toMatchObject({ status: 'ok', error: null });
  });

  it('explains a rejected token without exposing it', async () => {
    client.close();
    connect('wrong-secret');
    await api.poll();

    const body = await snapshot();
    expect(body.source.error).toBe('Proxmox rejected the API token');
    expect(JSON.stringify(body)).not.toContain('wrong-secret');
  });

  it('follows tasks until they finish', async () => {
    proxmox.state.tasks = [task('UPID:1')];
    await api.poll();
    expect((await tasks())[0]).toMatchObject({ vmName: 'vm-100', status: 'running', progress: null });

    proxmox.state.tasks = [task('UPID:1', { endtime: 1_700_000_009, status: 'start failed' })];
    await api.poll();
    expect((await tasks())[0]).toMatchObject({ status: 'failed', error: 'start failed' });
  });

  it('does not claim success for a running task that disappeared from the log', async () => {
    proxmox.state.tasks = [task('UPID:1')];
    await api.poll();
    proxmox.state.tasks = [];
    await api.poll();

    expect((await tasks())[0].status).toBe('unknown');
  });

  it('refuses to run actions', async () => {
    expect((await api.handle('POST', '/api/actions', {})).status).toBe(403);
  });
});
