import { hasPrivilege } from './permissions.js';

function toSnapshots(entries) {
  const current = entries.find(({ name }) => name === 'current')?.parent ?? null;
  return entries
    .filter(({ name }) => name !== 'current')
    .map(({ name, description, snaptime, vmstate }) => ({
      name,
      description: description?.trim() || null,
      createdAt: snaptime ? snaptime * 1000 : null,
      withMemory: Number(vmstate ?? 0) === 1,
      current: name === current,
    }))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function readSnapshots(client, { node, type, vmid }) {
  const path = `/nodes/${node}/${type}/${vmid}`;
  const [entries, feature, permissions] = await Promise.all([
    client.get(`${path}/snapshot`),
    client.get(`${path}/feature?feature=snapshot`).catch(() => null),
    client.get('/access/permissions').catch(() => null),
  ]);

  return {
    items: toSnapshots(entries),
    supported: feature === null || Boolean(Number(feature.hasFeature)),
    permitted: permissions === null || hasPrivilege(permissions, `/vms/${vmid}`, 'VM.Snapshot'),
  };
}

const COMMANDS = { create: 'snapshot', delete: 'delsnapshot', rollback: 'rollback' };

// Turns a request into the call to Proxmox.
export function snapshotCall({ operation, name, description, withMemory, start }, { type }, vm) {
  const call = { command: COMMANDS[operation], snapshot: name };
  if (operation === 'delete') return { ...call, method: 'DELETE', path: `/snapshot/${name}` };
  if (operation === 'rollback') {
    return { ...call, method: 'POST', path: `/snapshot/${name}/rollback`, params: start ? { start: 1 } : undefined };
  }

  const params = { snapname: name };
  if (description) params.description = description;
  if (withMemory && type === 'qemu' && vm.status === 'running') params.vmstate = 1;
  return { ...call, method: 'POST', path: '/snapshot', params };
}
