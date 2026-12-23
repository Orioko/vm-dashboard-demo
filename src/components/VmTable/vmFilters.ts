import type { InventoryScope, Vm } from '../../types';
import type { StateFilter } from '../../viewState';

export function matchesScope(vm: Vm, scope: InventoryScope) {
  if (scope.kind === 'cluster') return vm.cluster === scope.name;
  if (scope.kind === 'node') return vm.cluster === scope.cluster && vm.host === scope.name;
  return true;
}

export function filterVms(vms: Vm[], query: string, stateFilter: StateFilter) {
  const needle = query.trim().toLowerCase();
  if (!needle && stateFilter === 'all') return vms;

  return vms.filter(
    (vm) =>
      (stateFilter === 'all' || vm.status === stateFilter) &&
      (!needle ||
        vm.name.toLowerCase().includes(needle) ||
        vm.ipAddress?.startsWith(needle) ||
        vm.host.toLowerCase().includes(needle)),
  );
}

export function scopeTitle(scope: InventoryScope) {
  if (scope.kind === 'cluster') return scope.name;
  if (scope.kind === 'node') return `${scope.cluster} / ${scope.name}`;
  return 'All virtual machines';
}
