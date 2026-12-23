import { describe, expect, it } from 'vitest';

import type { Vm } from '../../types';
import { filterVms, matchesScope, scopeTitle, type VmFilters } from './vmFilters';

const vm = (overrides: Partial<Vm>): Vm => ({
  id: 'vm-00001',
  name: 'web-00001',
  cluster: 'cluster-a',
  host: 'node-01',
  ipAddress: '10.10.0.3',
  os: 'Debian 12',
  tags: [],
  status: 'running',
  cpuUsage: 10,
  memoryMb: 4096,
  memoryUsage: 20,
  lastBackup: 'unknown',
  updatedAt: 0,
  ...overrides,
});

const inventory = [
  vm({ id: '1', name: 'web-00001', host: 'node-01', ipAddress: '10.10.0.3', status: 'running', tags: ['prod', 'web'] }),
  vm({ id: '2', name: 'db-00002', host: 'node-02', ipAddress: '10.10.0.4', status: 'stopped', tags: ['Prod-db'] }),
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

const filter = (filters: Partial<VmFilters>) =>
  filterVms(inventory, { query: '', stateFilter: 'all', tag: null, backupFilter: 'all', ...filters });

describe('filterVms', () => {
  it('returns the same array when nothing filters', () => {
    expect(filter({ query: '  ' })).toBe(inventory);
  });

  it('searches by name, node and IP prefix, case-insensitively', () => {
    expect(filter({ query: 'DB' }).map((item) => item.id)).toEqual(['2']);
    expect(filter({ query: 'node-33' }).map((item) => item.id)).toEqual(['3']);
    expect(filter({ query: '10.10.' }).map((item) => item.id)).toEqual(['1', '2']);
  });

  it('filters by an exact tag and searches in part of it', () => {
    expect(filter({ tag: 'prod' }).map((item) => item.id)).toEqual(['1']);
    expect(filter({ query: 'prod' }).map((item) => item.id)).toEqual(['1', '2']);
    expect(filter({ tag: 'prod', stateFilter: 'stopped' })).toEqual([]);
  });

  it('finds machines without a backup or with an old one, but not those it knows nothing about', () => {
    const now = 100 * 86_400_000;
    const vms = (['never', 'unknown', now - 1000, 0] as const).map((lastBackup, i) => vm({ id: `${i}`, lastBackup }));
    const ids = (backupFilter: VmFilters['backupFilter']) =>
      filterVms(vms, { query: '', stateFilter: 'all', tag: null, backupFilter }, now).map((item) => item.id);

    expect(ids('none')).toEqual(['0']);
    expect(ids('old')).toEqual(['3']);
  });

  it('combines the search with the state filter', () => {
    expect(filter({ query: '10.10.', stateFilter: 'stopped' }).map((item) => item.id)).toEqual(['2']);
  });
});

describe('scopeTitle', () => {
  it('names the scope', () => {
    expect(scopeTitle({ kind: 'all' })).toBe('All virtual machines');
    expect(scopeTitle({ kind: 'node', cluster: 'cluster-a', name: 'node-01' })).toBe('cluster-a / node-01');
  });
});
