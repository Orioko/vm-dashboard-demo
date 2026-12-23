import { transport } from './transport';

const RETRY_DELAYS_MS = [500, 2000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function readJsonResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof error === 'string' ? error : `Server error (HTTP ${response.status})`);
  }
  if (body === null) throw new Error('The server returned an invalid response');

  return body as T;
}

export async function withRetry<T>(run: () => Promise<T>, delaysMs: readonly number[] = RETRY_DELAYS_MS): Promise<T> {
  for (const delay of delaysMs) {
    try {
      return await run();
    } catch {
      await sleep(delay);
    }
  }
  return run();
}

export const requestJson = async <T>(path: string, init?: RequestInit) =>
  readJsonResponse<T>(await transport.fetch(path, init));

export const postJson = <T>(path: string, body: unknown) =>
  requestJson<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const loadJson = <T>(path: string) => withRetry(() => requestJson<T>(path));
