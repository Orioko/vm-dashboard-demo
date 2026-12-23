const PATTERN = /^\/api\/vms\/([^/]+)\/(?:(details|snapshots)|metrics\/(hour|day|week))$/;

export function parseVmPath(pathname) {
  const match = PATTERN.exec(pathname);
  if (!match) return null;
  try {
    return { vmId: decodeURIComponent(match[1]), view: match[2] ?? 'metrics', range: match[3] ?? null };
  } catch {
    return null;
  }
}
