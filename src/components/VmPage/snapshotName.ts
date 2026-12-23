import type { Snapshot } from '../../types';

export const SNAPSHOT_NAME_PATTERN = '[A-Za-z][A-Za-z0-9_\\-]{1,39}';

const pad = (value: number) => String(value).padStart(2, '0');

export function suggestSnapshotName(now: Date) {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `snap-${date}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function snapshotNameError(name: string, snapshots: readonly Snapshot[]) {
  if (snapshots.some((snapshot) => snapshot.name === name))
    return 'This machine already has a snapshot with this name.';
  if (['current', 'pending', 'vzdump'].includes(name.toLowerCase())) return 'Proxmox uses this name itself.';
  return null;
}
