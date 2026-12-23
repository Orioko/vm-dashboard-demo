import { createAction } from '@reduxjs/toolkit';

import type { SourceState, Task, Vm } from '../types';

interface EventOf<Type extends string, Payload> {
  type: Type;
  seq: number;
  payload: Payload;
}

export type VmCreatedEvent = EventOf<'vm.created', Vm>;
export type VmUpdatedEvent = EventOf<'vm.updated', { id: string; changes: Partial<Vm> }>;
export type VmDeletedEvent = EventOf<'vm.deleted', { id: string }>;
export type SourceUpdatedEvent = EventOf<'source.updated', SourceState>;
export type TaskUpdatedEvent = EventOf<'task.updated', Task>;

export type InventoryEvent = VmCreatedEvent | VmUpdatedEvent | VmDeletedEvent | SourceUpdatedEvent;
export type RealtimeEvent = InventoryEvent | TaskUpdatedEvent;

const EVENT_TYPES: ReadonlySet<unknown> = new Set<RealtimeEvent['type']>([
  'vm.created',
  'vm.updated',
  'vm.deleted',
  'source.updated',
  'task.updated',
]);

export function isRealtimeEvent(data: unknown): data is RealtimeEvent {
  if (typeof data !== 'object' || data === null) return false;

  const { type, seq, payload } = data as Record<string, unknown>;
  return EVENT_TYPES.has(type) && typeof seq === 'number' && typeof payload === 'object' && payload !== null;
}

export const isInventoryEvent = (event: RealtimeEvent): event is InventoryEvent => event.type !== 'task.updated';

export function getEventKey(event: RealtimeEvent) {
  if (event.type === 'source.updated') return 'source';
  if (event.type === 'task.updated') return `task:${event.payload.id}`;
  return `vm:${event.payload.id}`;
}

export function mergeEvents(previous: RealtimeEvent, next: RealtimeEvent): RealtimeEvent {
  if (next.type !== 'vm.updated') return next;

  if (previous.type === 'vm.updated') {
    const changes = { ...previous.payload.changes, ...next.payload.changes };
    return { ...next, payload: { id: next.payload.id, changes } };
  }
  if (previous.type === 'vm.created') {
    return { ...previous, seq: next.seq, payload: { ...previous.payload, ...next.payload.changes } };
  }
  return previous;
}

export const eventsReceived = createAction<RealtimeEvent[]>('realtime/eventsReceived');
