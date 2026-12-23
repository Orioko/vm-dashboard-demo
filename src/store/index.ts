import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector, useStore } from 'react-redux';

import { connectionReducer } from './connectionSlice';
import { needsLogin, sessionReducer } from './sessionSlice';
import { tasksReducer } from './tasksSlice';
import { vmsReducer } from './vmsSlice';

const appReducer = combineReducers({
  vms: vmsReducer,
  tasks: tasksReducer,
  connection: connectionReducer,
  session: sessionReducer,
});

export type RootState = ReturnType<typeof appReducer>;

// Nothing loaded for one user may stay in memory for the next one.
export function rootReducer(state: RootState | undefined, action: UnknownAction): RootState {
  const next = appReducer(state, action);
  if (!needsLogin(next.session) || (state && needsLogin(state.session))) return next;

  return appReducer({ session: next.session } as RootState, { type: 'session/dataCleared' });
}

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
});

export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<typeof store>();
