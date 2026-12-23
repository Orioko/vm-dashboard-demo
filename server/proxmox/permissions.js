// Proxmox lists the paths the token has rights on; anything below them inherits, unless the right does not propagate.
export function hasPrivilege(permissions, path, privilege) {
  for (let current = path; ; current = current.slice(0, current.lastIndexOf('/')) || '/') {
    const privileges = permissions[current];
    if (privileges) return current === path ? privilege in privileges : Boolean(privileges[privilege]);
    if (current === '/') return false;
  }
}

export const canSeeBackups = (permissions, storage, vmid) =>
  hasPrivilege(permissions, `/storage/${storage}`, 'Datastore.Allocate') ||
  (hasPrivilege(permissions, `/storage/${storage}`, 'Datastore.AllocateSpace') &&
    hasPrivilege(permissions, `/vms/${vmid}`, 'VM.Backup'));
