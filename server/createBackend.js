import { createMockApi } from './mockApi.js';
import { createProxmoxClient } from './proxmox/client.js';
import { readProxmoxConfig } from './proxmox/config.js';
import { createProxmoxApi } from './proxmox/proxmoxApi.js';

export function createBackend(env) {
  if (env.PROXMOX_URL) {
    const config = readProxmoxConfig(env);
    const tlsNote = config.insecureTls ? ', TLS certificate is NOT verified' : '';
    return {
      api: createProxmoxApi({ client: createProxmoxClient(config), pollIntervalMs: config.pollIntervalMs }),
      simulation: false,
      description: `Proxmox VE at ${config.url.origin}, read-only${tlsNote}`,
    };
  }

  const vmCount = Number(env.VM_COUNT ?? 10_000);
  const eventsPerSecond = Number(env.EVENTS_PER_SECOND ?? 500);
  const snapshotDelayMs = Number(env.SNAPSHOT_DELAY_MS ?? 300);
  return {
    api: createMockApi({ vmCount, eventsPerSecond, snapshotDelayMs }),
    simulation: true,
    description: `simulated inventory, ${vmCount} VMs, ~${eventsPerSecond} events/s`,
  };
}
