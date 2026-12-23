import { createPicker } from './random.js';

const TRANSITIONS = {
  start: { from: ['stopped', 'paused', 'error'], during: 'starting', to: 'running' },
  stop: { from: ['running', 'error'], during: 'stopping', to: 'stopped' },
  reboot: { from: ['running'], during: 'rebooting', to: 'running' },
  forceStop: { from: ['running', 'paused', 'stopping', 'error'], during: 'stopping', to: 'stopped' },
};

const DEFAULT_FAILURE_CHANCE = 0.015;
const FAILURE_REASONS = [
  'Host is not responding',
  'Not enough free memory on host',
  'Storage request timed out',
  'Hypervisor rejected the operation',
];
const RECENT_TASKS_LIMIT = 200;

const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(value)));

export function createSimulation({ vms, random, emit, failureChance = DEFAULT_FAILURE_CHANCE }) {
  const pick = createPicker(random);
  const ids = [...vms.keys()];
  const activeTasks = new Map();
  // What a finished task changes, for tasks other than power actions.
  const jobs = new Map();
  const recentTasks = [];
  let taskCounter = 0;

  function updateVm(vm, changes) {
    Object.assign(vm, changes, { updatedAt: Date.now() });
    emit({ type: 'vm.updated', payload: { id: vm.id, changes: { ...changes, updatedAt: vm.updatedAt } } });
  }

  function emitTask(task) {
    emit({ type: 'task.updated', payload: { ...task } });
  }

  function tick(eventCount) {
    for (let i = 0; i < eventCount; i++) {
      const vm = vms.get(pick(ids));
      if (vm.status !== 'running') continue;

      updateVm(vm, {
        cpuUsage: clampPercent(vm.cpuUsage + (random() - 0.5) * 30),
        memoryUsage: clampPercent(vm.memoryUsage + (random() - 0.5) * 8),
      });
    }
  }

  function interruptTasks(vmId) {
    for (const task of activeTasks.values()) {
      if (task.vmId !== vmId || jobs.has(task.id)) continue;
      Object.assign(task, { status: 'failed', error: 'Interrupted by a forced stop' });
      finishTask(task);
      emitTask(task);
    }
  }

  function addTask(vm, action, initiator) {
    const task = {
      id: `task-${++taskCounter}`,
      vmId: vm.id,
      vmName: vm.name,
      action,
      initiator,
      status: 'running',
      progress: 0,
      error: null,
      startedAt: Date.now(),
      finishedAt: null,
    };
    activeTasks.set(task.id, task);
    return task;
  }

  const isLocked = (vmId) => [...jobs.keys()].some((taskId) => activeTasks.get(taskId)?.vmId === vmId);

  // `onDone` returns the state the machine ends up in, or nothing if the task does not affect it.
  function startJob(vmId, action, initiator, onDone) {
    const task = addTask(vms.get(vmId), action, initiator);
    jobs.set(task.id, onDone);
    emitTask(task);
    return { ...task };
  }

  function startTasks(vmIds, action, initiator) {
    const transition = TRANSITIONS[action];
    const tasks = [];
    const rejected = [];

    for (const vmId of vmIds) {
      const vm = vms.get(vmId);

      if (!vm) {
        rejected.push({ vmId, reason: 'VM not found' });
        continue;
      }
      if (isLocked(vmId)) {
        rejected.push({ vmId, reason: 'VM is locked by a snapshot task' });
        continue;
      }
      if (!transition.from.includes(vm.status)) {
        rejected.push({ vmId, reason: `Cannot ${action} a VM that is ${vm.status}` });
        continue;
      }

      if (action === 'forceStop') interruptTasks(vmId);

      const task = addTask(vm, action, initiator);
      updateVm(vm, { status: transition.during });
      emitTask(task);
      tasks.push({ ...task });
    }

    return { tasks, rejected };
  }

  function finishTask(task) {
    task.finishedAt = Date.now();
    activeTasks.delete(task.id);
    jobs.delete(task.id);
    recentTasks.unshift(task);
    recentTasks.length = Math.min(recentTasks.length, RECENT_TASKS_LIMIT);
  }

  function settle(vm, status) {
    const running = status === 'running';
    updateVm(vm, { status, cpuUsage: running ? 5 : 0, memoryUsage: running ? 20 : 0 });
  }

  function stepTasks() {
    for (const task of activeTasks.values()) {
      const vm = vms.get(task.vmId);
      const onDone = jobs.get(task.id);

      if (random() < failureChance) {
        task.status = 'failed';
        task.error = pick(FAILURE_REASONS);
        finishTask(task);
        if (!onDone) settle(vm, 'error');
        emitTask(task);
        continue;
      }

      task.progress = Math.min(100, task.progress + 5 + Math.round(random() * 20));

      if (task.progress === 100) {
        const status = onDone ? onDone() : TRANSITIONS[task.action].to;
        task.status = 'succeeded';
        finishTask(task);
        if (status) settle(vm, status);
      }

      emitTask(task);
    }
  }

  function listTasks() {
    return [...activeTasks.values(), ...recentTasks].map((task) => ({ ...task }));
  }

  return { tick, startTasks, startJob, isLocked, stepTasks, listTasks };
}
