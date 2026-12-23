import { describe, expect, it } from 'vitest';

import { createAuthFromEnv } from './createAuthFromEnv.js';

const real = { host: '0.0.0.0', simulation: false };

describe('createAuthFromEnv', () => {
  it('refuses to expose a real inventory without a login', () => {
    expect(() => createAuthFromEnv({}, real)).toThrow('without a login');
    expect(createAuthFromEnv({ AUTH_DISABLED: '1' }, real)).toBeNull();
    expect(createAuthFromEnv({}, { ...real, host: '127.0.0.1' })).toBeNull();
    expect(createAuthFromEnv({}, { ...real, simulation: true })).toBeNull();
  });

  it('refuses to allow actions without a login, even behind a proxy or on localhost', () => {
    const local = { host: '127.0.0.1', simulation: false, allowsActions: true };
    expect(() => createAuthFromEnv({}, local)).toThrow('AUTH_USERS_FILE');
    expect(() => createAuthFromEnv({ AUTH_DISABLED: '1' }, local)).toThrow('AUTH_USERS_FILE');
  });

  it('refuses to start with a login nobody can use', () => {
    expect(() => createAuthFromEnv({ AUTH_USERS_FILE: 'missing/users.json' }, real)).toThrow('has no users');
  });
});
