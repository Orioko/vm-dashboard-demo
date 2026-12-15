import type { Transport } from '../api/transport';
import type { SocketLike } from '../realtime/socketClient';
import type { FromWorker, ToWorker } from './protocol';

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;
const ABNORMAL_CLOSURE = 1006;

export function createWorkerTransport(): Transport {
  const worker = new Worker(new URL('./mockApi.worker.ts', import.meta.url), { type: 'module' });
  const pendingRequests = new Map<number, (response: Response) => void>();
  const sockets = new Map<number, WorkerSocket>();
  let nextRequestId = 1;
  let nextSocketId = 1;

  const post = (message: ToWorker) => worker.postMessage(message);

  class WorkerSocket implements SocketLike {
    readyState = CONNECTING;
    onopen: SocketLike['onopen'] = null;
    onmessage: SocketLike['onmessage'] = null;
    onclose: SocketLike['onclose'] = null;
    onerror: SocketLike['onerror'] = null;
    private readonly id = nextSocketId++;

    constructor() {
      sockets.set(this.id, this);
      post({ type: 'connect', socketId: this.id });
    }

    send(data: string) {
      if (this.readyState === OPEN) post({ type: 'send', socketId: this.id, data });
    }

    close(code = 1000) {
      if (this.readyState === CLOSED) return;
      this.readyState = CLOSED;
      sockets.delete(this.id);
      post({ type: 'disconnect', socketId: this.id });
      queueMicrotask(() => this.onclose?.(new CloseEvent('close', { code })));
    }

    opened() {
      this.readyState = OPEN;
      this.onopen?.(new Event('open'));
    }

    received(data: string) {
      this.onmessage?.(new MessageEvent('message', { data }));
    }

    terminated() {
      this.readyState = CLOSED;
      sockets.delete(this.id);
      this.onclose?.(new CloseEvent('close', { code: ABNORMAL_CLOSURE }));
    }
  }

  worker.onmessage = ({ data: message }: MessageEvent<FromWorker>) => {
    switch (message.type) {
      case 'response': {
        const body = JSON.stringify(message.body);
        pendingRequests.get(message.id)?.(
          new Response(body, { status: message.status, headers: { 'Content-Type': 'application/json' } }),
        );
        pendingRequests.delete(message.id);
        return;
      }
      case 'opened':
        sockets.get(message.socketId)?.opened();
        return;
      case 'message':
        sockets.get(message.socketId)?.received(message.data);
        return;
      case 'closed':
        sockets.get(message.socketId)?.terminated();
    }
  };

  const request = (path: string, init?: RequestInit) =>
    new Promise<Response>((resolve) => {
      const id = nextRequestId++;
      pendingRequests.set(id, resolve);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      post({ type: 'request', id, method: init?.method ?? 'GET', path, body });
    });

  return {
    fetch: request,
    WebSocket: WorkerSocket,
    socketUrl: () => 'worker://mock-api/ws',
  };
}
