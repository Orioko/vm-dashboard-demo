import { expect, it } from 'vitest';

import { formatCores, formatMemory, formatPercent, formatRate, formatUptime } from './format';

it('formats values for people', () => {
  expect([0, 512, 1536, 5 * 1024 ** 2].map(formatRate)).toEqual(['0 B/s', '512 B/s', '1.5 KB/s', '5 MB/s']);
  expect([0, 0.04, 6.19, 50.4].map(formatPercent)).toEqual(['0%', '0%', '6.2%', '50%']);
  expect([128, 1536, 32768].map(formatMemory)).toEqual(['128 MB', '1.5 GB', '32 GB']);
  expect([1, 4].map(formatCores)).toEqual(['1 core', '4 cores']);
  expect([30_000, 95 * 60_000, 50 * 3_600_000].map(formatUptime)).toEqual(['0 min', '1 h 35 min', '2 d 2 h']);
});
