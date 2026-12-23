import { describe, expect, it } from 'vitest';

import type { SessionInfo, Vm } from '../types';
import { rootReducer } from './index';
import { selectReadOnly } from './permissions';
import { fetchSession, login, logout } from './sessionSlice';
import { fetchVmsSnapshot } from './vmsSlice';

const signedIn: SessionInfo = { authRequired: true, user: { name: 'anna', role: 'operator' } };
const signedOut: SessionInfo = { authRequired: true, user: null };
const credentials = { name: 'anna', password: 'secret' };

const snapshot = {
  items: [{ id: 'a' } as Vm],
  seq: 1,
  backend: { name: 'Lab', readOnly: false, simulation: false, maxVmsPerAction: 100 },
  source: { status: 'ok' as const, error: null, lastSuccessAt: 0 },
};

function dashboard() {
  let state = rootReducer(undefined, login.fulfilled(signedIn, 'l1', credentials));
  state = rootReducer(state, fetchVmsSnapshot.pending('s1', undefined));
  return rootReducer(state, fetchVmsSnapshot.fulfilled(snapshot, 's1', undefined));
}

describe('session', () => {
  it('drops the inventory on sign-out and ignores data that arrives afterwards', () => {
    let state = rootReducer(dashboard(), fetchVmsSnapshot.pending('s2', undefined));
    expect(state.vms.ids).toEqual(['a']);

    state = rootReducer(state, logout.fulfilled(signedOut, 'o1', undefined));
    state = rootReducer(state, fetchVmsSnapshot.fulfilled(snapshot, 's2', undefined));

    expect(state.vms.ids).toEqual([]);
    expect(state.vms.backend).toBeNull();
  });

  it('drops the inventory when the server says the session has ended', () => {
    let state = rootReducer(dashboard(), fetchSession.pending('c1', undefined));
    state = rootReducer(state, fetchSession.fulfilled(signedOut, 'c1', undefined));

    expect(state.vms.ids).toEqual([]);
  });

  it('does not let an older session check undo a login', () => {
    let state = rootReducer(undefined, fetchSession.pending('c1', undefined));
    state = rootReducer(state, login.fulfilled(signedIn, 'l1', credentials));
    state = rootReducer(state, fetchSession.fulfilled(signedOut, 'c1', undefined));

    expect(state.session.user?.name).toBe('anna');
  });

  it('keeps the dashboard when the session check fails because the server is down', () => {
    let state = rootReducer(dashboard(), fetchSession.pending('c1', undefined));
    state = rootReducer(state, fetchSession.rejected(new Error('offline'), 'c1', undefined));

    expect(state.session.status).toBe('ready');
    expect(state.vms.ids).toEqual(['a']);
  });

  it('makes the dashboard read-only for viewers', () => {
    const state = dashboard();
    expect(selectReadOnly(state)).toBe(false);

    const viewer: SessionInfo = { authRequired: true, user: { name: 'bob', role: 'viewer' } };
    expect(selectReadOnly(rootReducer(state, login.fulfilled(viewer, 'l2', credentials)))).toBe(true);
  });
});
