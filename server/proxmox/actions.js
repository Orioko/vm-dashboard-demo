import { randomUUID } from 'node:crypto';

import { snapshotCall } from './snapshots.js';

const CONCURRENCY = 4;
const FORCE_STOPPABLE = new Set(['running', 'paused', 'stopping']);

function planCommand(action, guest, vm) {
  if (action === 'start' && vm.status === 'stopped') return 'start';
  // A hibernated guest is stopped and starts from its saved state; one paused in memory has to be resumed.
  if (action === 'start' && vm.status === 'paused') return guest.status === 'stopped' ? 'start' : 'resume';
  if (action === 'stop' && vm.status === 'running') return 'shutdown';
  if (action === 'reboot' && vm.status === 'running') return 'reboot';
  if (action === 'forceStop' && guest.status !== 'stopped' && FORCE_STOPPABLE.has(vm.status)) return 'stop';
  return null;
}

// A shutdown the guest ignores keeps it locked, so a plain stop would fail until the shutdown times out.
const powerCall = (command, vm) => ({
  method: 'POST',
  path: `/status/${command}`,
  params: command === 'stop' && vm.status === 'stopping' ? { 'overrule-shutdown': 1 } : undefined,
});

function refusal(action, vm) {
  if (action === 'forceStop') return `Cannot force a VM to stop while it is ${vm.status}`;
  if (action === 'stop' && vm.status === 'paused') return 'Resume a suspended VM before shutting it down';
  return `Cannot ${action} a VM that is ${vm.status}`;
}

export function createProxmoxActions({ client, audit, now = Date.now }) {
  const inFlight = new Set();
  const initiators = new Map(
    audit.recent.filter((record) => record.taskId).map((record) => [record.taskId, record.user]),
  );

  function plan(action, vmIds, find) {
    const accepted = [];
    const rejected = [];

    for (const vmId of vmIds) {
      const { guest, vm } = find(vmId);
      if (!guest || !vm) {
        rejected.push({ vmId, reason: 'VM not found' });
      } else if (inFlight.has(vmId)) {
        rejected.push({ vmId, reason: 'Another action on this VM is being sent' });
      } else {
        const command = planCommand(action, guest, vm);
        if (command) accepted.push({ vmId, guest, vm, command, ...powerCall(command, vm) });
        else rejected.push({ vmId, reason: refusal(action, vm) });
      }
    }
    return { accepted, rejected };
  }

  async function send({ vmId, guest, vm, method, path, params }, action, user) {
    const { node, type, vmid } = guest;
    try {
      const taskId = await client.command(method, `/nodes/${node}/${type}/${vmid}${path}`, params);
      initiators.set(taskId, user);
      const task = {
        id: taskId,
        vmId,
        vmName: vm.name,
        action: taskId.split(':')[5] ?? action,
        initiator: user,
        status: 'running',
        progress: null,
        error: null,
        startedAt: now(),
        finishedAt: null,
      };
      return { vmId, result: 'accepted', taskId, task };
    } catch (error) {
      return { vmId, result: error.answered ? 'refused' : 'unknown', error: error.message };
    }
  }

  async function execute({ accepted, rejected }, action, user) {
    if (accepted.length === 0) return { tasks: [], rejected };

    const request = { requestId: randomUUID(), user, action };
    for (const { vmId } of accepted) inFlight.add(vmId);

    try {
      // Nothing is sent to Proxmox unless there is a record of who asked for it.
      await audit.write(
        accepted.map(({ vmId, vm, command, snapshot }) => ({
          ...request,
          event: 'requested',
          vmId,
          vmName: vm.name,
          node: vm.host,
          command,
          snapshot,
        })),
      );

      const results = [];
      const queue = [...accepted];
      const work = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) results.push(await send(item, action, user));
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, work));

      await audit
        .write(results.map(({ vmId, result, taskId, error }) => ({ ...request, event: result, vmId, taskId, error })))
        .catch((error) => console.error(`Could not write action results to the audit log: ${error.message}`));

      for (const { vmId, error } of results) if (error) rejected.push({ vmId, reason: error });
      return { tasks: results.flatMap(({ task }) => task ?? []), rejected };
    } finally {
      for (const { vmId } of accepted) inFlight.delete(vmId);
    }
  }

  const run = ({ action, vmIds, user, find }) => execute(plan(action, vmIds, find), action, user);

  function runSnapshot({ request, user, find }) {
    const { vmId, operation } = request;
    const { guest, vm } = find(vmId);
    const rejected = [];
    if (!guest || !vm) rejected.push({ vmId, reason: 'VM not found' });
    else if (inFlight.has(vmId)) rejected.push({ vmId, reason: 'Another action on this VM is being sent' });

    const accepted = rejected.length > 0 ? [] : [{ vmId, guest, vm, ...snapshotCall(request, guest, vm) }];
    return execute({ accepted, rejected }, `${operation}Snapshot`, user);
  }

  return { run, runSnapshot, initiatorOf: (taskId) => initiators.get(taskId) };
}
