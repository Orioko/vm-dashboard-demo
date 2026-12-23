import { describe, expect, it } from 'vitest';

import { readProxmoxConfig } from './config.js';

const env = {
  PROXMOX_URL: 'https://pve.example.com:8006',
  PROXMOX_TOKEN_ID: 'dashboard@pve!read',
  PROXMOX_TOKEN_SECRET: 'secret',
};

describe('readProxmoxConfig', () => {
  it('verifies TLS unless told otherwise', () => {
    expect(readProxmoxConfig(env)).toMatchObject({ insecureTls: false, pollIntervalMs: 5000 });
  });

  it('refuses to send the token over plain http to another machine', () => {
    expect(() => readProxmoxConfig({ ...env, PROXMOX_URL: 'http://pve.example.com:8006' })).toThrow('https');
  });

  it('names the missing or malformed setting', () => {
    expect(() => readProxmoxConfig({ ...env, PROXMOX_TOKEN_SECRET: '' })).toThrow('PROXMOX_TOKEN_SECRET');
    expect(() => readProxmoxConfig({ ...env, PROXMOX_TOKEN_ID: 'root' })).toThrow('user@realm!token');
  });
});
