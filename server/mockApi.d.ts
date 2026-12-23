export interface MockApiOptions {
  vmCount: number;
  eventsPerSecond: number;
  snapshotDelayMs: number;
  failureChance?: number;
  seed?: number;
}

export interface MockResponse {
  status: number;
  body: unknown;
}

export interface MockClient {
  send: (message: string) => void;
  terminate: () => void;
}

export interface MockConnection {
  receive: (raw: string) => void;
  disconnect: () => void;
}

export interface MockApi {
  start: () => void;
  stop: () => void;
  handle: (method: string, pathname: string, body?: unknown, user?: { name: string } | null) => Promise<MockResponse>;
  connect: (client: MockClient) => MockConnection;
}

export function createMockApi(options: MockApiOptions): MockApi;
