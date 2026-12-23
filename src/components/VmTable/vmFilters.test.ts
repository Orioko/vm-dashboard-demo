import { describe, expect, it } from 'vitest';

import type { Vm } from '../../types';
import { filterVms, matchesScope, scopeTitle } from './vmFilters';

const vm = (overrides: Partial<Vm>): Vm => ({
  id: 'vm-00001',
  name: 'web-00001',
  cluster: 'cluster-a',
  host: 'node-01',
  ipAddress: '10.10.0.3',
  os: 'Debian 12',
  status: 'running',
  cpuUsage: 10,
  memoryMb: 4096,
  memoryUsage: 20,
  updatedAt: 0,
  ...overrides,
});

const inventory = [
  vm({ id: '1', name: 'web-00001', host: 'node-01', ipAddress: '10.10.0.3', status: 'running' }),
  vm({ id: '2', name: 'db-00002', host: 'node-02', ipAddress: '10.10.0.4', status: 'stopped' }),
  vm({ id: '3', name: 'cache-00003', host: 'node-33', cluster: 'cluster-b', ipAddress: '10.11.0.5', status: 'error' }),
];

describe('matchesScope', () => {
  it('matches clusters and nodes', () => {
    expect(inventory.filter((item) => matchesScope(item, { kind: 'cluster', name: 'cluster-b' }))).toHaveLength(1);
    expect(
      inventory.filter((item) => matchesScope(item, { kind: 'node', cluster: 'cluster-a', name: 'node-02' })),
    ).toHaveLength(1);
    expect(
      inventory.filter((item) => matchesScope(item, { kind: 'node', cluster: 'cluster-b', name: 'node-02' })),
    ).toHaveLength(0);
    expect(inventory.filter((item) => matchesScope(item, { kind: 'all' }))).toHaveLength(3);
  });
});

describe('filterVms', () => {
  it('returns the same array when nothing filters', () => {
    expect(filterVms(inventory, '  ', 'all')).toBe(inventory);
  });

  it('searches by name, node and IP prefix, case-insensitively', () => {
    expect(filterVms(inventory, 'DB', 'all').map((item) => item.id)).toEqual(['2']);
    expect(filterVms(inventory, 'node-33', 'all').map((item) => item.id)).toEqual(['3']);
    expect(filterVms(inventory, '10.10.', 'all').map((item) => item.id)).toEqual(['1', '2']);
  });

  it('combines the search with the state filter', () => {
    expect(filterVms(inventory, '10.10.', 'stopped').map((item) => item.id)).toEqual(['2']);
  });
});

describe('scopeTitle', () => {
  it('names the scope', () => {
    expect(scopeTitle({ kind: 'all' })).toBe('All virtual machines');
    expect(scopeTitle({ kind: 'node', cluster: 'cluster-a', name: 'node-01' })).toBe('cluster-a / node-01');
  });
});
