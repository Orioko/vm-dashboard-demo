export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface SocketLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
}

export type SocketConstructor = new (url: string) => SocketLike;

export interface SocketClientOptions {
  url: string;
  onMessage: (data: unknown) => void;
  onOpen?: (info: { isReconnect: boolean }) => void;
  onStatusChange?: (status: ConnectionStatus) => void;
  pingIntervalMs?: number;
  pongTimeoutMs?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  random?: () => number;
  WebSocketImpl?: SocketConstructor;
}

export interface SocketClient {
  connect: () => void;
  close: () => void;
}

const OPEN = 1;
const HEARTBEAT_TIMEOUT_CODE = 4000;

export function getReconnectDelay(attempt: number, baseDelayMs: number, maxDelayMs: number, random: () => number) {
  const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}

const isPong = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'pong';

export function createSocketClient({
  url,
  onMessage,
  onOpen,
  onStatusChange,
  pingIntervalMs = 30_000,
  pongTimeoutMs = 10_000,
  baseDelayMs = 500,
  maxDelayMs = 15_000,
  random = Math.random,
  WebSocketImpl = WebSocket,
}: SocketClientOptions): SocketClient {
  let socket: SocketLike | null = null;
  let attempt = 0;
  let hasBeenOpen = false;
  let stopped = true;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  let pongTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const detach = (target: SocketLike) => {
    target.onopen = null;
    target.onmessage = null;
    target.onclose = null;
    target.onerror = null;
  };

  const stopHeartbeat = () => {
    clearInterval(pingTimer);
    clearTimeout(pongTimer);
    pongTimer = undefined;
  };

  const scheduleReconnect = () => {
    onStatusChange?.('reconnecting');
    reconnectTimer = setTimeout(open, getReconnectDelay(attempt++, baseDelayMs, maxDelayMs, random));
  };

  const dropUnresponsive = (target: SocketLike) => {
    stopHeartbeat();
    detach(target);
    target.close(HEARTBEAT_TIMEOUT_CODE, 'heartbeat timeout');
    socket = null;
    if (!stopped) scheduleReconnect();
  };

  function open() {
    onStatusChange?.(hasBeenOpen ? 'reconnecting' : 'connecting');

    const current = new WebSocketImpl(url);
    socket = current;

    current.onopen = () => {
      const isReconnect = hasBeenOpen;
      hasBeenOpen = true;
      attempt = 0;
      onStatusChange?.('open');

      pingTimer = setInterval(() => {
        if (current.readyState !== OPEN) return;
        current.send(JSON.stringify({ type: 'ping' }));
        pongTimer ??= setTimeout(() => dropUnresponsive(current), pongTimeoutMs);
      }, pingIntervalMs);

      onOpen?.({ isReconnect });
    };

    current.onmessage = (event: MessageEvent) => {
      clearTimeout(pongTimer);
      pongTimer = undefined;

      let data: unknown;
      try {
        data = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!isPong(data)) onMessage(data);
    };

    current.onclose = () => {
      detach(current);
      stopHeartbeat();
      socket = null;
      if (!stopped) scheduleReconnect();
    };
  }

  return {
    connect() {
      if (!stopped) return;
      stopped = false;
      open();
    },
    close() {
      stopped = true;
      stopHeartbeat();
      clearTimeout(reconnectTimer);

      if (socket) {
        detach(socket);
        socket.close(1000, 'client closed');
        socket = null;
      }

      onStatusChange?.('closed');
    },
  };
}
