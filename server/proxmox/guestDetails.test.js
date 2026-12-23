import { describe, expect, it } from 'vitest';

import { createGuestDetails } from './guestDetails.js';

const container = (uptime) => ({ id: 'lxc/1', type: 'lxc', node: 'pve1', vmid: 1, status: 'running', uptime });

function setup() {
  const state = { time: 0, interfaces: [], addressRequests: 0 };
  const client = {
    get: async (path) => {
      if (path.endsWith('/config')) return { ostype: 'alpine' };
      state.addressRequests += 1;
      return state.interfaces;
    },
  };
  return { state, details: createGuestDetails(client, () => state.time) };
}

describe('guest details', () => {
  it('soon asks again for the address of a guest that has just booted', async () => {
    const { state, details } = setup();
    await details.refresh([container(1)]);
    expect(details.get('lxc/1').ipAddress).toBeNull();

    state.interfaces = [{ name: 'eth0', inet: '10.0.0.5/24' }];
    state.time = 11_000;
    await details.refresh([container(12)]);
    expect(details.get('lxc/1').ipAddress).toBe('10.0.0.5');
  });

  it('does not keep asking long-running guests that report no address', async () => {
    const { state, details } = setup();
    await details.refresh([container(3600)]);
    state.time = 60_000;
    await details.refresh([container(3660)]);
    expect(state.addressRequests).toBe(1);
  });
});
