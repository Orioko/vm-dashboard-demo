import { createMockApi, type MockConnection } from '../../server/mockApi.js';
import type { FromWorker, ToWorker } from './protocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage: (message: FromWorker) => void;
}

const scope = self as unknown as WorkerScope;
const post = (message: FromWorker) => scope.postMessage(message);

const api = createMockApi({ vmCount: 10_000, eventsPerSecond: 500, snapshotDelayMs: 300 });
const connections = new Map<number, MockConnection>();

function connect(socketId: number) {
  const connection = api.connect({
    send: (data) => post({ type: 'message', socketId, data }),
    terminate: () => {
      connections.delete(socketId);
      post({ type: 'closed', socketId });
    },
  });

  connections.set(socketId, connection);
  post({ type: 'opened', socketId });
}

scope.onmessage = ({ data: message }) => {
  switch (message.type) {
    case 'request':
      api.handle(message.method, message.path, message.body).then(({ status, body }) => {
        post({ type: 'response', id: message.id, status, body });
      });
      return;
    case 'connect':
      connect(message.socketId);
      return;
    case 'send':
      connections.get(message.socketId)?.receive(message.data);
      return;
    case 'disconnect':
      connections.get(message.socketId)?.disconnect();
      connections.delete(message.socketId);
  }
};

api.start();
