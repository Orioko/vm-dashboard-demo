import { expect, it } from 'vitest';

import { SNAPSHOT_NAME_PATTERN, snapshotNameError, suggestSnapshotName } from './snapshotName';

const valid = new RegExp(`^(?:${SNAPSHOT_NAME_PATTERN})$`, 'v');

it('suggests a name that Proxmox accepts', () => {
  const name = suggestSnapshotName(new Date(2026, 0, 5, 7, 9));
  expect(name).toBe('snap-2026-01-05-0709');
  expect(valid.test(name)).toBe(true);
});

it('refuses names that are taken or reserved', () => {
  const taken = { name: 'old', description: null, createdAt: 0, withMemory: false, current: true };
  expect(snapshotNameError('old', [taken])).toContain('already has');
  expect(snapshotNameError('Current', [])).toContain('itself');
  expect(snapshotNameError('new', [taken])).toBeNull();
  for (const name of ['1st', 'a b', 'x', 'a'.repeat(41)]) expect(valid.test(name)).toBe(false);
});
