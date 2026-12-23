import type { LastBackup } from '../types';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const OLD_BACKUP_DAYS = 7;

export function backupAge(lastBackup: LastBackup, now: number) {
  if (lastBackup === 'unknown') return '—';
  if (lastBackup === 'never') return 'No backup';

  const age = Math.max(0, now - lastBackup);
  if (age < HOUR_MS) return 'Within an hour';
  if (age < 2 * DAY_MS) return `${Math.floor(age / HOUR_MS)} h ago`;
  return `${Math.floor(age / DAY_MS)} days ago`;
}

export const isOldBackup = (lastBackup: LastBackup, now: number) =>
  typeof lastBackup === 'number' && now - lastBackup > OLD_BACKUP_DAYS * DAY_MS;
