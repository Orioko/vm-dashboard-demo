export function createHub() {
  const clients = new Set();
  let seq = 0;
  let eventsToDrop = 0;

  function emit(event) {
    const message = JSON.stringify({ ...event, seq: ++seq });

    if (eventsToDrop > 0) {
      eventsToDrop -= 1;
      return;
    }

    for (const client of clients) {
      if (!client.stalled) client.send(message);
    }
  }

  function connect({ send, terminate }) {
    const client = { send, terminate, stalled: false };
    clients.add(client);

    return {
      receive(raw) {
        if (client.stalled) return;

        let message;
        try {
          message = JSON.parse(raw);
        } catch {
          return;
        }

        if (message?.type === 'ping') send(JSON.stringify({ type: 'pong' }));
      },
      disconnect() {
        clients.delete(client);
      },
    };
  }

  function dropConnections() {
    const dropped = clients.size;
    for (const client of [...clients]) client.terminate();
    clients.clear();
    return dropped;
  }

  function stallConnections() {
    for (const client of clients) client.stalled = true;
    return clients.size;
  }

  function dropEvents(count) {
    eventsToDrop += count;
    return eventsToDrop;
  }

  return { emit, connect, dropConnections, stallConnections, dropEvents, currentSeq: () => seq };
}
