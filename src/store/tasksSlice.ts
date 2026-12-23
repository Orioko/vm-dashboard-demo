import { createAsyncThunk, createEntityAdapter, createSlice } from '@reduxjs/toolkit';

import { loadJson, requestJson } from '../api/requestJson';
import { eventsReceived, type TaskUpdatedEvent } from '../realtime/events';
import type { Task, VmAction } from '../types';
import type { RootState } from './index';

const TASKS_LIMIT = 200;

const tasksAdapter = createEntityAdapter<Task>({
  sortComparer: (a, b) => b.startedAt - a.startedAt,
});

const initialState = tasksAdapter.getInitialState({
  requestedVmIds: {} as Record<string, true>,
  actionError: null as string | null,
  snapshotRequestId: null as string | null,
  pendingEvents: [] as TaskUpdatedEvent[],
});

type TasksState = typeof initialState;

interface ActionResponse {
  tasks: Task[];
  rejected: { vmId: string; reason: string }[];
}

export const runVmAction = createAsyncThunk(
  'tasks/runVmAction',
  ({ vmIds, action }: { vmIds: string[]; action: VmAction }) =>
    requestJson<ActionResponse>('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vmIds, action }),
    }),
);

export const fetchTasks = createAsyncThunk('tasks/fetch', () => loadJson<{ items: Task[]; seq: number }>('/api/tasks'));

function pruneFinished(state: TasksState) {
  const overflow = state.ids.length - TASKS_LIMIT;
  if (overflow <= 0) return;

  const removable = state.ids
    .slice()
    .reverse()
    .filter((id) => state.entities[id].status !== 'running')
    .slice(0, overflow);
  tasksAdapter.removeMany(state, removable);
}

function clearRequested(state: TasksState, vmIds: string[]) {
  for (const id of vmIds) delete state.requestedVmIds[id];
}

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {
    actionErrorDismissed(state) {
      state.actionError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(runVmAction.pending, (state, action) => {
        for (const id of action.meta.arg.vmIds) state.requestedVmIds[id] = true;
        state.actionError = null;
      })
      .addCase(runVmAction.fulfilled, (state, action) => {
        tasksAdapter.addMany(state, action.payload.tasks);
        clearRequested(state, action.meta.arg.vmIds);
        pruneFinished(state);

        const { rejected } = action.payload;
        if (rejected.length > 0) {
          state.actionError = `${rejected.length} VM(s) skipped: ${rejected[0].reason}`;
        }
      })
      .addCase(runVmAction.rejected, (state, action) => {
        clearRequested(state, action.meta.arg.vmIds);
        state.actionError = action.error.message ?? 'Action failed';
      })
      .addCase(fetchTasks.pending, (state, action) => {
        state.snapshotRequestId = action.meta.requestId;
        state.pendingEvents = [];
      })
      .addCase(fetchTasks.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.snapshotRequestId) return;

        const { items, seq } = action.payload;
        const newer = state.pendingEvents.filter((event) => event.seq > seq).map((event) => event.payload);
        tasksAdapter.setAll(state, items);
        tasksAdapter.upsertMany(state, newer);
        state.snapshotRequestId = null;
        state.pendingEvents = [];
        pruneFinished(state);
      })
      .addCase(fetchTasks.rejected, (state, action) => {
        if (action.meta.requestId !== state.snapshotRequestId) return;
        state.snapshotRequestId = null;
        state.pendingEvents = [];
      })
      .addCase(eventsReceived, (state, action) => {
        const events = action.payload.filter((event) => event.type === 'task.updated');
        if (events.length === 0) return;

        if (state.snapshotRequestId !== null) state.pendingEvents.push(...events);
        tasksAdapter.upsertMany(
          state,
          events.map((event) => event.payload),
        );
        pruneFinished(state);
      });
  },
});

export const tasksReducer = tasksSlice.reducer;
export const { actionErrorDismissed } = tasksSlice.actions;

export const { selectAll: selectAllTasks } = tasksAdapter.getSelectors<RootState>((state) => state.tasks);
