const sameValue = (a, b) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((item, i) => item === b[i]) : a === b;

function changedFields(previous, next) {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !sameValue(previous[key], value)));
}

export function diffVms(current, next, now) {
  const vms = new Map();
  const events = [];

  for (const [id, vm] of next) {
    const previous = current.get(id);
    if (!previous) {
      const created = { ...vm, updatedAt: now };
      vms.set(id, created);
      events.push({ type: 'vm.created', payload: created });
      continue;
    }

    const changes = changedFields(previous, vm);
    if (Object.keys(changes).length === 0) {
      vms.set(id, previous);
      continue;
    }

    changes.updatedAt = now;
    vms.set(id, { ...previous, ...changes });
    events.push({ type: 'vm.updated', payload: { id, changes } });
  }

  for (const id of current.keys()) {
    if (!next.has(id)) events.push({ type: 'vm.deleted', payload: { id } });
  }

  return { vms, events };
}

export function diffTasks(current, next, limit) {
  const merged = new Map(current);

  for (const task of current.values()) {
    if (task.status === 'running' && !next.has(task.id)) merged.set(task.id, { ...task, status: 'unknown' });
  }
  for (const task of next.values()) merged.set(task.id, task);

  const newest = [...merged.values()].sort((a, b) => b.startedAt - a.startedAt).slice(0, limit);
  const events = newest
    .filter((task) => {
      const previous = current.get(task.id);
      return !previous || Object.keys(changedFields(previous, task)).length > 0;
    })
    .map((task) => ({ type: 'task.updated', payload: task }));

  return { tasks: new Map(newest.map((task) => [task.id, task])), events };
}
