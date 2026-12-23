import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { openAuditLog } from './auditLog.js';

let directory;
beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), 'vm-dashboard-audit-'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

it('appends dated records in order and reads them back after a restart', async () => {
  const file = path.join(directory, 'nested', 'audit.jsonl');
  const log = openAuditLog(file, () => 0);
  await Promise.all([log.write([{ user: 'anna' }, { user: 'bob' }]), log.write([{ user: 'eve' }])]);

  expect(openAuditLog(file).recent).toEqual(
    ['anna', 'bob', 'eve'].map((user) => ({ at: '1970-01-01T00:00:00.000Z', user })),
  );
});

it('keeps existing records and skips damaged lines', async () => {
  const file = path.join(directory, 'audit.jsonl');
  writeFileSync(file, '{"user":"anna"}\n{"user":\n');
  const log = openAuditLog(file);
  expect(log.recent).toEqual([{ user: 'anna' }]);

  await log.write([{ user: 'bob' }]);
  expect(readFileSync(file, 'utf8')).toMatch(/^\{"user":"anna"\}\n/);
});

it('fails to open when the log cannot be written', () => {
  expect(() => openAuditLog(directory)).toThrow();
});
