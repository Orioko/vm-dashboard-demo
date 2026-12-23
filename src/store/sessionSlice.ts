import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';

import { postJson, requestJson } from '../api/requestJson';
import type { SessionInfo } from '../types';

interface SessionState extends SessionInfo {
  status: 'checking' | 'ready' | 'unavailable';
  requestId: string | null;
}

const initialState: SessionState = { status: 'checking', authRequired: false, user: null, requestId: null };

export const fetchSession = createAsyncThunk('session/fetch', () => requestJson<SessionInfo>('/api/session'), {
  condition: (_, { getState }) => (getState() as { session: SessionState }).session.requestId === null,
});

export const login = createAsyncThunk('session/login', (credentials: { name: string; password: string }) =>
  postJson<SessionInfo>('/api/login', credentials),
);

export const logout = createAsyncThunk('session/logout', () => postJson<SessionInfo>('/api/logout', {}));

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSession.pending, (state, action) => {
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchSession.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        return { ...action.payload, status: 'ready', requestId: null };
      })
      .addCase(fetchSession.rejected, (state, action) => {
        if (action.meta.requestId !== state.requestId) return;
        state.requestId = null;
        if (state.status !== 'ready') state.status = 'unavailable';
      })
      .addMatcher(isAnyOf(login.fulfilled, logout.fulfilled), (_state, action) => ({
        ...action.payload,
        status: 'ready',
        requestId: null,
      }));
  },
});

export const sessionReducer = sessionSlice.reducer;

export const needsLogin = ({ status, authRequired, user }: SessionState) =>
  status === 'ready' && authRequired && user === null;
