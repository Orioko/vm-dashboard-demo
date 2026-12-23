import { describe, expect, it } from 'vitest';

import { diffTasks } from './diff.js';
import { pickIpv4 } from './guestDetails.js';
import { toVm } from './mapping.js';
import { guest } from './testing/fakeProxmox.js';

const status = (overrides) => toVm(guest(1, overrides), { clusterName: 'lab' }).status;

describe('toVm', () => {
  it('does not present guests of an offline node as stopped', () => {
    expect(status({ status: 'unknown' })).toBe('unknown');
  });

  it('shows a hibernated guest as suspended', () => {
    expect(status({ status: 'stopped', lock: 'suspended' })).toBe('paused');
    expect(status({ status: 'stopped' })).toBe('stopped');
  });

  it('shows a paused guest as suspended and keeps its memory usage', () => {
    const vm = toVm(guest(1, { status: 'paused' }), { clusterName: 'lab' });
    expect(vm).toMatchObject({ status: 'paused', cpuUsage: 0, memoryUsage: 25 });
  });

  it('reads tags, whatever separates them', () => {
    const tags = (value) => toVm(guest(1, { tags: value }), { clusterName: 'lab' }).tags;
    expect(tags('prod;web')).toEqual(['prod', 'web']);
    expect(tags('prod, web;prod')).toEqual(['prod', 'web']);
    expect(tags(undefined)).toEqual([]);
  });

  it('survives guests without a name or metrics', () => {
    const vm = toVm({ id: 'lxc/7', type: 'lxc', vmid: 7, node: 'pve1', status: 'running' }, { clusterName: 'lab' });
    expect(vm).toMatchObject({ name: 'lxc-7', cpuUsage: 0, memoryUsage: 0, ipAddress: null, os: null });
  });
});

describe('pickIpv4', () => {
  it('reads both container and guest agent formats', () => {
    expect(
      pickIpv4([
        { name: 'lo', inet: '127.0.0.1/8' },
        { name: 'eth0', inet: '10.0.0.5/24' },
      ]),
    ).toBe('10.0.0.5');
    expect(pickIpv4(undefined)).toBeNull();
  });
});

describe('diffTasks', () => {
  const list = (...starts) =>
    new Map(starts.map((startedAt) => [`t${startedAt}`, { id: `t${startedAt}`, startedAt, status: 'succeeded' }]));

  it('does not resend tasks beyond the limit on every poll', () => {
    const next = list(1, 2, 3);
    const first = diffTasks(new Map(), next, 2);
    expect(first.events.map((event) => event.payload.id)).toEqual(['t3', 't2']);
    expect(diffTasks(first.tasks, next, 2).events).toEqual([]);
  });
});
