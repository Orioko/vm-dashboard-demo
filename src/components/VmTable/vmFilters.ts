import type { InventoryScope, Vm } from '../../types';
import type { ViewState } from '../../viewState';

export function matchesScope(vm: Vm, scope: InventoryScope) {
  if (scope.kind === 'cluster') return vm.cluster === scope.name;
  if (scope.kind === 'node') return vm.cluster === scope.cluster && vm.host === scope.name;
  return true;
}

export type VmFilters = Pick<ViewState, 'query' | 'stateFilter' | 'tag'>;

export function filterVms(vms: Vm[], { query, stateFilter, tag }: VmFilters) {
  const needle = query.trim().toLowerCase();
  if (!needle && stateFilter === 'all' && tag === null) return vms;

  return vms.filter(
    (vm) =>
      (stateFilter === 'all' || vm.status === stateFilter) &&
      (tag === null || vm.tags.includes(tag)) &&
      (!needle ||
        vm.name.toLowerCase().includes(needle) ||
        vm.ipAddress?.startsWith(needle) ||
        vm.host.toLowerCase().includes(needle) ||
        vm.tags.some((item) => item.toLowerCase().includes(needle))),
  );
}

export function scopeTitle(scope: InventoryScope) {
  if (scope.kind === 'cluster') return scope.name;
  if (scope.kind === 'node') return `${scope.cluster} / ${scope.name}`;
  return 'All virtual machines';
}
