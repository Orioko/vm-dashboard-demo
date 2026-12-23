import { createAsyncThunk, createEntityAdapter, createSlice } from '@reduxjs/toolkit';

import { loadJson } from '../api/requestJson';
import { eventsReceived, type InventoryEvent, isInventoryEvent } from '../realtime/events';
import type { BackendInfo, SourceState, Vm } from '../types';
import type { RootState } from './index';

const vmsAdapter = createEntityAdapter<Vm>();

type LoadStatus = 'idle' | 'loading' | 'ready' | 'failed';

const initialState = vmsAdapter.getInitialState({
  loadStatus: 'idle' as LoadStatus,
  error: null as string | null,
  snapshotSeq: 0,
  snapshotRequestId: null as string | null,
  structureVersion: 0,
  pendingEvents: [] as InventoryEvent[],
  backend: null as BackendInfo | null,
  source: null as SourceState | null,
});

type VmsState = typeof initialState;

export interface VmsSnapshot {
  items: Vm[];
  seq: number;
  backend: BackendInfo;
  source: SourceState;
}

export const fetchVmsSnapshot = createAsyncThunk('vms/fetchSnapshot', () => loadJson<VmsSnapshot>('/api/vms'));

const STRUCTURAL_FIELDS: ReadonlyArray<keyof Vm> = ['name', 'cluster', 'host', 'ipAddress', 'os', 'tags', 'status'];

function applyEvent(state: VmsState, event: InventoryEvent): boolean {
  switch (event.type) {
    case 'vm.created':
      vmsAdapter.setOne(state, event.payload);
      return true;
    case 'vm.deleted':
      vmsAdapter.removeOne(state, event.payload.id);
      return true;
    case 'vm.updated':
      vmsAdapter.updateOne(state, event.payload);
      return STRUCTURAL_FIELDS.some((field) => field in event.payload.changes);
    case 'source.updated':
      state.source = event.payload;
      return false;
  }
}

function applyEvents(state: VmsState, events: InventoryEvent[]) {
  let structural = false;

  for (const event of events) {
    if (event.seq > state.snapshotSeq) structural = applyEvent(state, event) || structural;
  }

  if (structural) state.structureVersion += 1;
}

const vmsSlice = createSlice({
  name: 'vms',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchVmsSnapshot.pending, (state, action) => {
        state.loadStatus = 'loading';
        state.error = null;
        state.snapshotRequestId = action.meta.requestId;
        state.pendingEvents = [];
      })
      .addCase(fetchVmsSnapshot.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.snapshotRequestId) return;

        vmsAdapter.setAll(state, action.payload.items);
        state.snapshotSeq = action.payload.seq;
        state.structureVersion += 1;
        state.loadStatus = 'ready';

        state.backend = action.payload.backend;
        state.source = action.payload.source;

        const pending = state.pendingEvents;
        state.pendingEvents = [];
        applyEvents(state, pending);
      })
      .addCase(fetchVmsSnapshot.rejected, (state, action) => {
        if (action.meta.requestId !== state.snapshotRequestId) return;

        state.loadStatus = 'failed';
        state.error = action.error.message ?? 'Unknown error';
        state.pendingEvents = [];
      })
      .addCase(eventsReceived, (state, action) => {
        const events = action.payload.filter(isInventoryEvent);
        if (events.length === 0) return;

        if (state.loadStatus === 'loading') state.pendingEvents.push(...events);
        else applyEvents(state, events);
      });
  },
});

export const vmsReducer = vmsSlice.reducer;

export const {
  selectAll: selectAllVms,
  selectById: selectVmById,
  selectTotal: selectVmCount,
} = vmsAdapter.getSelectors<RootState>((state) => state.vms);
