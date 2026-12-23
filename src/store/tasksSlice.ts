import { createAsyncThunk, createEntityAdapter, createSlice } from '@reduxjs/toolkit';

import { loadJson, postJson } from '../api/requestJson';
import { eventsReceived, type TaskUpdatedEvent } from '../realtime/events';
import type { SnapshotRequest, Task, VmAction } from '../types';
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
    postJson<ActionResponse>('/api/actions', { vmIds, action }),
);

export const runSnapshot = createAsyncThunk('tasks/runSnapshot', (request: SnapshotRequest) =>
  postJson<ActionResponse>('/api/snapshots', request),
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

function requestSent(state: TasksState, vmIds: string[]) {
  for (const id of vmIds) state.requestedVmIds[id] = true;
  state.actionError = null;
}

function requestAccepted(state: TasksState, tasks: Task[], vmIds: string[]) {
  tasksAdapter.addMany(state, tasks);
  clearRequested(state, vmIds);
  pruneFinished(state);
}

function requestFailed(state: TasksState, message: string | undefined, vmIds: string[]) {
  clearRequested(state, vmIds);
  state.actionError = message ?? 'Action failed';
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
        requestSent(state, action.meta.arg.vmIds);
      })
      .addCase(runVmAction.fulfilled, (state, action) => {
        requestAccepted(state, action.payload.tasks, action.meta.arg.vmIds);

        const { rejected } = action.payload;
        if (rejected.length > 0) {
          state.actionError = `${rejected.length} VM(s) skipped: ${rejected[0].reason}`;
        }
      })
      .addCase(runVmAction.rejected, (state, action) => {
        requestFailed(state, action.error.message, action.meta.arg.vmIds);
      })
      .addCase(runSnapshot.pending, (state, action) => {
        requestSent(state, [action.meta.arg.vmId]);
      })
      .addCase(runSnapshot.fulfilled, (state, action) => {
        const { tasks, rejected } = action.payload;
        requestAccepted(state, tasks, [action.meta.arg.vmId]);
        if (rejected.length > 0) state.actionError = rejected[0].reason;
      })
      .addCase(runSnapshot.rejected, (state, action) => {
        requestFailed(state, action.error.message, [action.meta.arg.vmId]);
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
