const PATTERN = /^\/api\/vms\/([^/]+)\/(?:(details)|metrics\/(hour|day|week))$/;

export function parseVmPath(pathname) {
  const match = PATTERN.exec(pathname);
  if (!match) return null;
  try {
    return { vmId: decodeURIComponent(match[1]), range: match[3] ?? null };
  } catch {
    return null;
  }
}
