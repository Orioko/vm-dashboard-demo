import { describe, expect, it } from 'vitest';

import type { Vm } from '../types';
import { isRealtimeEvent, mergeEvents, type RealtimeEvent } from './events';

const vm = { id: 'a', name: 'web', cpuUsage: 1 } as Vm;
const created: RealtimeEvent = { type: 'vm.created', seq: 1, payload: vm };
const updated: RealtimeEvent = { type: 'vm.updated', seq: 2, payload: { id: 'a', changes: { cpuUsage: 9 } } };
const deleted: RealtimeEvent = { type: 'vm.deleted', seq: 3, payload: { id: 'a' } };

describe('mergeEvents', () => {
  it('folds an update into the VM created in the same batch', () => {
    expect(mergeEvents(created, updated)).toEqual({ type: 'vm.created', seq: 2, payload: { ...vm, cpuUsage: 9 } });
  });

  it('lets the last of create and delete win', () => {
    expect(mergeEvents(updated, deleted)).toBe(deleted);
    expect(mergeEvents(deleted, created)).toBe(created);
  });
});

describe('isRealtimeEvent', () => {
  it('rejects unknown types and empty payloads', () => {
    expect(isRealtimeEvent(created)).toBe(true);
    expect(isRealtimeEvent({ type: 'vm.updated', seq: 1, payload: null })).toBe(false);
    expect(isRealtimeEvent({ type: 'pong' })).toBe(false);
  });
});
