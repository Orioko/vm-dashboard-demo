// Browsers let any site open a WebSocket to this server, so the Origin has to be checked here.
export function isSameOrigin({ origin, host }) {
  if (!origin) return true;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
