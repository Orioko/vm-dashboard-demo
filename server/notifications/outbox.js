const MAX_LINES = 20;
const MAX_TEXT_LENGTH = 4096;
const DELAYED_AFTER_MS = 60_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clock = (time) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// Joins messages that come together, so that a failed node does not send one per guest, and retries until delivered.
export function createOutbox({ send, batchMs = 2000, retryMs = [5000, 30_000, 120_000, 300_000], now = Date.now }) {
  let lines = [];
  let omitted = 0;
  let working = false;

  function takeText() {
    const text = lines.map(({ text, at }) => (now() - at > DELAYED_AFTER_MS ? `${clock(at)} ${text}` : text));
    if (omitted > 0) text.push(`…and ${omitted} more`);
    lines = [];
    omitted = 0;
    return text.join('\n').slice(0, MAX_TEXT_LENGTH);
  }

  async function deliver() {
    await wait(batchMs);
    for (let attempt = 0; lines.length > 0; attempt += 1) {
      const batch = { lines, omitted };
      try {
        await send(takeText());
        attempt = -1;
      } catch (error) {
        console.error(`Could not send a notification: ${error.message}`);
        if (error.permanent) continue;

        const added = lines;
        lines = [...batch.lines, ...added].slice(0, MAX_LINES);
        omitted += batch.omitted + batch.lines.length + added.length - lines.length;
        await wait(error.retryAfterMs ?? retryMs[Math.min(attempt, retryMs.length - 1)]);
      }
    }
  }

  function add(text) {
    if (lines.length < MAX_LINES) lines.push({ text, at: now() });
    else omitted += 1;
    if (working) return;

    working = true;
    void deliver().finally(() => {
      working = false;
    });
  }

  return { add };
}
