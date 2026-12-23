import type { LastBackup } from '../../types';
import type { BackupFilter } from '../../viewState';
import { isOldBackup } from '../backupStatus';

export function matchesBackup(lastBackup: LastBackup, filter: BackupFilter, now: number) {
  if (filter === 'none') return lastBackup === 'never';
  if (filter === 'old') return isOldBackup(lastBackup, now);
  return true;
}

// Machines without a backup come before the oldest one, those nothing is known about go last.
export function backupSortKey(lastBackup: LastBackup) {
  if (lastBackup === 'unknown') return undefined;
  return lastBackup === 'never' ? 0 : lastBackup;
}
