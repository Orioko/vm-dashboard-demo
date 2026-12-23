import { describe, expect, it, vi } from 'vitest';

import type { Vm } from '../../types';
import { buildVmMenuItems, type VmMenuOptions } from './vmMenuItems';

const vm = (id: string, status: Vm['status']): Vm => ({
  id,
  name: `web-${id}`,
  cluster: 'cluster-a',
  host: 'node-01',
  ipAddress: `10.10.0.${id}`,
  os: 'Debian 12',
  tags: [],
  status,
  cpuUsage: 0,
  memoryMb: 4096,
  memoryUsage: 0,
  lastBackup: 'unknown',
  updatedAt: 0,
});

const build = (overrides: Partial<VmMenuOptions>) =>
  buildVmMenuItems({
    targets: [],
    requestedVmIds: {},
    readOnly: false,
    maxVmsPerAction: 2,
    canShowNode: true,
    onAction: vi.fn(),
    onOpen: vi.fn(),
    onCopy: vi.fn(),
    onShowNode: vi.fn(),
    ...overrides,
  });

const byId = (items: ReturnType<typeof build>) => Object.fromEntries(items.map((item) => [item.id, item]));

describe('buildVmMenuItems', () => {
  it('enables only the actions the VM state allows', () => {
    const items = byId(build({ targets: [vm('1', 'running')] }));

    expect(items.start.disabled).toBe(true);
    expect(items.stop.disabled).toBe(false);
    expect(items.reboot.disabled).toBe(false);
  });

  it('enables an action when at least one of several VMs allows it', () => {
    const items = byId(build({ targets: [vm('1', 'running'), vm('2', 'stopped')] }));

    expect(items.start).toMatchObject({ label: 'Power on (2)', disabled: false });
    expect(items['copy-name'].label).toBe('Copy 2 names');
    expect(items['show-node']).toBeUndefined();
  });

  it('disables actions for VMs with a request in flight', () => {
    const items = byId(build({ targets: [vm('1', 'stopped')], requestedVmIds: { '1': true } }));

    expect(items.start.disabled).toBe(true);
  });

  it('disables actions above the limit of the backend', () => {
    const targets = ['1', '2', '3'].map((id) => vm(id, 'stopped'));
    expect(byId(build({ targets })).start.disabled).toBe(true);
  });

  it('leaves only harmless items on a read-only connection', () => {
    const target = { ...vm('1', 'running'), ipAddress: null };
    const items = build({ targets: [target], readOnly: true });

    expect(items.map((item) => item.id)).toEqual(['open', 'copy-name', 'copy-ip', 'show-node']);
    expect(items[0].separatorBefore).toBe(false);
    expect(items[2].disabled).toBe(true);
  });

  it('copies names one per line', () => {
    const onCopy = vi.fn();
    byId(build({ targets: [vm('1', 'running'), vm('2', 'running')], onCopy }))['copy-name'].onSelect();

    expect(onCopy).toHaveBeenCalledWith('web-1\nweb-2');
  });

  it('offers to open the node of a single VM outside the node view', () => {
    const onShowNode = vi.fn();
    const target = vm('1', 'running');
    const items = byId(build({ targets: [target], onShowNode }));

    items['show-node'].onSelect();
    expect(onShowNode).toHaveBeenCalledWith(target);
    expect(byId(build({ targets: [target], canShowNode: false }))['show-node']).toBeUndefined();
  });
});
