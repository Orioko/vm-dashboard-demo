import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readJsonResponse, withRetry } from './requestJson';

describe('readJsonResponse', () => {
  it('returns the parsed body', async () => {
    await expect(readJsonResponse(new Response('{"seq":1}'))).resolves.toEqual({ seq: 1 });
  });

  it('uses the error message sent by the server', async () => {
    const response = new Response('{"error":"At most 1000 VMs per action"}', { status: 400 });
    await expect(readJsonResponse(response)).rejects.toThrow('At most 1000 VMs per action');
  });

  it('reports the status when a proxy answers without JSON', async () => {
    await expect(readJsonResponse(new Response('', { status: 502 }))).rejects.toThrow('Server error (HTTP 502)');
  });

  it('rejects a successful response that is not JSON', async () => {
    await expect(readJsonResponse(new Response('<html>'))).rejects.toThrow('invalid response');
  });
});

describe('withRetry', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('retries after a failure', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('ok');
    const result = withRetry(run, [100, 200]);
    await vi.advanceTimersByTimeAsync(100);

    await expect(result).resolves.toBe('ok');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('gives up with the last error when every attempt fails', async () => {
    const run = vi.fn().mockRejectedValue(new Error('offline'));
    const result = expect(withRetry(run, [100, 200])).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(300);

    await result;
    expect(run).toHaveBeenCalledTimes(3);
  });
});
