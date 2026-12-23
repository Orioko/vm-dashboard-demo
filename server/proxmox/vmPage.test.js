import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createProxmoxClient } from './client.js';
import { createProxmoxApi } from './proxmoxApi.js';
import { guest, startFakeProxmox, TOKEN_ID, TOKEN_SECRET } from './testing/fakeProxmox.js';
import { readDisks, readNetworks, toVmDetails } from './vmConfig.js';
import { toMetrics } from './vmMetrics.js';

describe('VM details', () => {
  it('reads disks and networks of virtual machines, without CD drives', () => {
    const config = {
      scsi10: 'local-lvm:vm-1-disk-1,size=8G',
      scsi2: 'ceph:vm-1-disk-0,iothread=1,size=32G',
      ide2: 'local:iso/debian.iso,media=cdrom',
      ide0: 'none,media=cdrom',
      scsihw: 'virtio-scsi-single',
      net0: 'virtio=BC:24:11:AB:07:2B,bridge=vmbr0,firewall=1',
    };
    expect(readDisks('qemu', config)).toEqual([
      { name: 'scsi2', storage: 'ceph', size: '32G' },
      { name: 'scsi10', storage: 'local-lvm', size: '8G' },
    ]);
    expect(readNetworks(config)).toEqual([{ name: 'net0', bridge: 'vmbr0', macAddress: 'BC:24:11:AB:07:2B' }]);
  });

  it('reads containers', () => {
    const config = {
      rootfs: 'local-lvm:vm-101-disk-0,size=1G',
      mp0: '/srv/data,mp=/data',
      net0: 'name=eth0,bridge=vmbr0,hwaddr=BC:24:11:AB:07:2B,ip=10.0.0.5/24,type=veth',
    };
    expect(readDisks('lxc', config)).toEqual([
      { name: 'mp0', storage: null, size: null },
      { name: 'rootfs', storage: 'local-lvm', size: '1G' },
    ]);
    expect(readNetworks(config)[0]).toEqual({ name: 'eth0', bridge: 'vmbr0', macAddress: 'BC:24:11:AB:07:2B' });
  });

  it('knows a machine that has just started from one that is off', () => {
    expect(toVmDetails(guest(1, { uptime: 0 }), {}, 100_000).startedAt).toBe(100_000);
    expect(toVmDetails(guest(1, { uptime: 0, status: 'stopped' }), {}, 100_000).startedAt).toBeNull();
  });

  it('does not pass secrets on', () => {
    const details = toVmDetails(
      guest(1, { uptime: 60, tags: 'web;prod' }),
      { cipassword: 'x1y2z3', sshkeys: 'k1' },
      100_000,
    );
    expect(details).toMatchObject({ startedAt: 40_000, tags: ['web', 'prod'], startOnBoot: false });
    expect(JSON.stringify(details)).not.toMatch(/x1y2z3|k1/);
  });
});

describe('VM metrics', () => {
  const sample = (time, overrides) => ({ time, cpu: 0.5, mem: 1, maxmem: 4, netin: 10, netout: 0, ...overrides });

  it('converts units and keeps gaps', () => {
    const [first, gap] = toMetrics([sample(60), { time: 120, maxmem: 4 }, sample(180)]);
    expect(first).toEqual({ time: 60_000, cpu: 50, memory: 25, netIn: 10, netOut: 0, diskRead: null, diskWrite: null });
    expect(gap.cpu).toBeNull();
  });

  it('drops the unfinished last interval, but not the time a machine was off', () => {
    expect(toMetrics([sample(60), { time: 120 }])).toHaveLength(1);
    expect(toMetrics([sample(60), { time: 120 }, { time: 180 }])).toHaveLength(3);
  });

  it('averages long histories', () => {
    const points = toMetrics(Array.from({ length: 1440 }, (_, i) => sample(i * 60, { cpu: i % 2 })));
    expect(points).toHaveLength(240);
    expect(points[0].cpu).toBe(50);
    expect(points.at(-1).time).toBe(1439 * 60_000);
  });
});

describe('VM page requests', () => {
  let proxmox;
  let client;
  let api;

  beforeEach(async () => {
    proxmox = await startFakeProxmox();
    client = createProxmoxClient({ url: proxmox.url, tokenId: TOKEN_ID, tokenSecret: TOKEN_SECRET });
    api = createProxmoxApi({ client, pollIntervalMs: 60_000 });
    proxmox.state.responses['/nodes/pve1/qemu/100/rrddata?timeframe=day&cf=AVERAGE'] = [{ time: 60, cpu: 0.1 }];
    await api.poll();
  });

  afterEach(() => {
    client.close();
    proxmox.close();
  });

  it('serves details and history of a known guest only', async () => {
    expect((await api.handle('GET', '/api/vms/qemu%2F100/details')).status).toBe(200);
    expect((await api.handle('GET', '/api/vms/qemu%2F100/metrics/day')).body.points).toHaveLength(1);
    expect((await api.handle('GET', '/api/vms/qemu%2F999/details')).status).toBe(404);
    expect((await api.handle('GET', '/api/vms/qemu%2F100/metrics/year')).status).toBe(404);
    expect((await api.handle('GET', '/api/vms/%E0%A4%A/details')).status).toBe(404);
  });

  it('explains a failed request', async () => {
    proxmox.state.failing = true;
    const { status, body } = await api.handle('GET', '/api/vms/qemu%2F100/details');
    expect([status, body.error]).toEqual([502, 'Proxmox answered with HTTP 503']);
  });
});
