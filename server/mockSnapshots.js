const DAY_MS = 86_400_000;

const indexOf = (vmId) => Number(vmId.replace(/\D/g, ''));

function initialSnapshots(vm, now) {
  if (indexOf(vm.id) % 3 !== 0) return [];
  const snapshot = (name, description, daysAgo, current) => ({
    name,
    description,
    createdAt: now - daysAgo * DAY_MS,
    withMemory: false,
    current,
  });
  return [snapshot('before-upgrade', 'Before the system upgrade', 3, true), snapshot('clean-install', null, 41, false)];
}

export function createMockSnapshots(now = Date.now) {
  const byVm = new Map();

  function of(vm) {
    if (!byVm.has(vm.id)) byVm.set(vm.id, initialSnapshots(vm, now()));
    return byVm.get(vm.id);
  }

  function refusal(vm, { operation, name }) {
    const exists = of(vm).some((snapshot) => snapshot.name === name);
    if (operation === 'create') return exists ? `Snapshot name '${name}' already used` : null;
    return exists ? null : `Snapshot '${name}' does not exist`;
  }

  function apply(vm, { operation, name, description, withMemory }) {
    const others = of(vm).filter((snapshot) => snapshot.name !== name);
    if (operation === 'delete') {
      byVm.set(vm.id, others);
      return;
    }
    const target =
      operation === 'create'
        ? { name, description: description || null, createdAt: now(), withMemory }
        : of(vm).find((snapshot) => snapshot.name === name);
    const items = [{ ...target, current: true }, ...others.map((snapshot) => ({ ...snapshot, current: false }))];
    byVm.set(
      vm.id,
      items.sort((a, b) => b.createdAt - a.createdAt),
    );
  }

  return { list: (vm) => ({ items: of(vm), supported: true, permitted: true }), refusal, apply };
}
