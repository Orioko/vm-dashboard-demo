import { createWorkerTransport } from '../demo/workerTransport';
import type { SocketConstructor } from '../realtime/socketClient';

export interface Transport {
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
  WebSocket: SocketConstructor;
  socketUrl: () => string;
}

const networkTransport: Transport = {
  fetch: (path, init) => fetch(path, init),
  WebSocket,
  socketUrl: () => `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`,
};

export const transport: Transport =
  import.meta.env.VITE_BACKEND === 'worker' ? createWorkerTransport() : networkTransport;
