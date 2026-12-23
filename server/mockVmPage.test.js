import { expect, it } from 'vitest';

import { mockVmMetrics } from './mockVmPage.js';

const vm = { id: 'vm-00001', status: 'running', cpuUsage: 40, memoryUsage: 70 };

it('ends the simulated history at the current usage', () => {
  for (const range of ['hour', 'day', 'week']) {
    expect(mockVmMetrics(vm, range, 1e12).at(-1)).toMatchObject({ cpu: 40, memory: 70 });
  }
});

it('has no history for a machine that is off', () => {
  expect(mockVmMetrics({ ...vm, status: 'stopped' }, 'hour').every((point) => point.cpu === null)).toBe(true);
});
