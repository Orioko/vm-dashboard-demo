import { expect, it } from 'vitest';

import { backupAge, isOldBackup } from './backupStatus';

const HOUR = 3_600_000;
const NOW = 1000 * HOUR;

it('describes the age of a backup, and tells a missing one from an unknown one', () => {
  expect(backupAge('never', NOW)).toBe('No backup');
  expect(backupAge('unknown', NOW)).toBe('—');
  expect(backupAge(NOW + 5000, NOW)).toBe('Within an hour');
  expect(backupAge(NOW - 47 * HOUR, NOW)).toBe('47 h ago');
  expect(backupAge(NOW - 49 * HOUR, NOW)).toBe('2 days ago');
});

it('calls a backup old after a week', () => {
  expect(isOldBackup(NOW - 167 * HOUR, NOW)).toBe(false);
  expect(isOldBackup(NOW - 169 * HOUR, NOW)).toBe(true);
  expect(isOldBackup('never', NOW)).toBe(false);
});
