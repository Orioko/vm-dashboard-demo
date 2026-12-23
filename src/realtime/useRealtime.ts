import { useEffect, useEffectEvent } from 'react';

import { transport } from '../api/transport';
import { metrics } from '../metrics';
import { useAppDispatch } from '../store';
import { connectionStatusChanged } from '../store/connectionSlice';
import { resync } from '../store/resync';
import { fetchSession } from '../store/sessionSlice';
import { createEventBuffer } from './eventBuffer';
import { eventsReceived, getEventKey, isRealtimeEvent, mergeEvents, type RealtimeEvent } from './events';
import { createSequenceTracker } from './sequence';
import { createSocketClient } from './socketClient';

const PING_INTERVAL_MS = 5_000;
const PONG_TIMEOUT_MS = 3_000;

export function useRealtime({ batching }: { batching: boolean }) {
  const dispatch = useAppDispatch();
  const isBatching = useEffectEvent(() => batching);

  useEffect(() => {
    const sequence = createSequenceTracker();

    const apply = (events: RealtimeEvent[]) => {
      metrics.storeUpdates += 1;
      dispatch(eventsReceived(events));
    };

    const buffer = createEventBuffer<RealtimeEvent>({ onFlush: apply, getKey: getEventKey, merge: mergeEvents });

    const client = createSocketClient({
      url: transport.socketUrl(),
      WebSocketImpl: transport.WebSocket,
      pingIntervalMs: PING_INTERVAL_MS,
      pongTimeoutMs: PONG_TIMEOUT_MS,
      onMessage: (data) => {
        if (!isRealtimeEvent(data)) return;

        const check = sequence.check(data.seq);
        if (check === 'duplicate') return;
        if (check === 'gap') dispatch(resync('gap'));

        metrics.eventsReceived += 1;

        if (isBatching()) {
          buffer.push(data);
        } else {
          buffer.flush();
          apply([data]);
        }
      },
      onOpen: () => {
        sequence.reset();
        dispatch(resync('connected'));
      },
      onStatusChange: (status) => {
        dispatch(connectionStatusChanged(status));
        // The browser does not say why a socket was refused, so ask whether the session is still valid.
        if (status === 'reconnecting') dispatch(fetchSession());
      },
    });

    client.connect();

    return () => {
      client.close();
      buffer.dispose();
    };
  }, [dispatch]);
}
