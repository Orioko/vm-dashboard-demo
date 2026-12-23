const OPERATIONS = new Set(['create', 'delete', 'rollback']);
const NAME = /^[a-z][\w-]{1,39}$/i;
// `current` is how Proxmox calls the present state, the others mark its own snapshots and pending changes.
const RESERVED_NAMES = new Set(['current', 'pending', 'vzdump']);
const MAX_DESCRIPTION_LENGTH = 1000;

export function parseSnapshotRequest(body) {
  const { operation, vmId, name, description = '' } = body ?? {};
  if (!OPERATIONS.has(operation) || typeof vmId !== 'string') {
    return { error: 'Expected { "operation": "create" | "delete" | "rollback", "vmId": string, "name": string }' };
  }
  if (typeof name !== 'string' || !NAME.test(name) || RESERVED_NAMES.has(name.toLowerCase())) {
    return { error: 'A snapshot name has 2 to 40 letters, digits, "-" or "_" and starts with a letter' };
  }
  if (typeof description !== 'string' || description.length > MAX_DESCRIPTION_LENGTH) {
    return { error: `A description has at most ${MAX_DESCRIPTION_LENGTH} characters` };
  }
  return {
    operation,
    vmId,
    name,
    description: description.trim(),
    withMemory: body.withMemory === true,
    start: body.start === true,
  };
}
