import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createOutbox } from './outbox.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const add = (outbox, count) => Array.from({ length: count }, (_, i) => outbox.add(`m${i + 1}`));

it('joins messages that come together and limits their number', async () => {
  const send = vi.fn();
  const outbox = createOutbox({ send });
  add(outbox, 25);
  await vi.advanceTimersByTimeAsync(3000);

  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0].split('\n')).toHaveLength(21);
  expect(send.mock.calls[0][0]).toMatch(/m20\n…and 5 more$/);
});

it('keeps messages while the network is down and says when they happened', async () => {
  const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
  const outbox = createOutbox({ send, retryMs: [40_000] });
  add(outbox, 1);
  await vi.advanceTimersByTimeAsync(10_000);
  outbox.add('later');
  await vi.advanceTimersByTimeAsync(100_000);

  expect(send).toHaveBeenCalledTimes(3);
  expect(send.mock.calls[2][0]).toMatch(/^\d\d:\d\d m1\n\d\d:\d\d later$/);
});

it('waits as long as Telegram asks', async () => {
  const send = vi.fn().mockRejectedValueOnce(Object.assign(new Error('slow down'), { retryAfterMs: 60_000 }));
  add(createOutbox({ send }), 1);

  await vi.advanceTimersByTimeAsync(50_000);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(send).toHaveBeenCalledTimes(2);
});

it('drops a refused message and still sends the next one', async () => {
  const send = vi.fn().mockRejectedValueOnce(Object.assign(new Error('chat not found'), { permanent: true }));
  const outbox = createOutbox({ send });
  add(outbox, 1);
  await vi.advanceTimersByTimeAsync(600_000);
  expect(send).toHaveBeenCalledTimes(1);

  outbox.add('next');
  await vi.advanceTimersByTimeAsync(3000);
  expect(send).toHaveBeenLastCalledWith('next');
});
