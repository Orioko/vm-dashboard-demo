import { openAuditLog } from './audit/auditLog.js';
import { createMockApi } from './mockApi.js';
import { createProxmoxActions } from './proxmox/actions.js';
import { createProxmoxClient } from './proxmox/client.js';
import { readProxmoxConfig } from './proxmox/config.js';
import { createProxmoxApi } from './proxmox/proxmoxApi.js';

export function createBackend(env) {
  if (env.PROXMOX_URL) {
    const config = readProxmoxConfig(env);
    const tlsNote = config.insecureTls ? ', TLS certificate is NOT verified' : '';
    const client = createProxmoxClient(config);
    const auditFile = env.AUDIT_LOG_FILE ?? './data/audit.jsonl';
    const actions = config.allowActions ? createProxmoxActions({ client, audit: openAuditLog(auditFile) }) : null;
    const access = actions ? `actions allowed, audit log in ${auditFile}` : 'read-only';
    return {
      api: createProxmoxApi({ client, pollIntervalMs: config.pollIntervalMs, actions }),
      simulation: false,
      allowsActions: config.allowActions,
      description: `Proxmox VE at ${config.url.origin}, ${access}${tlsNote}`,
    };
  }

  const vmCount = Number(env.VM_COUNT ?? 10_000);
  const eventsPerSecond = Number(env.EVENTS_PER_SECOND ?? 500);
  const snapshotDelayMs = Number(env.SNAPSHOT_DELAY_MS ?? 300);
  const failureChance = env.TASK_FAILURE_CHANCE ? Number(env.TASK_FAILURE_CHANCE) : undefined;
  return {
    api: createMockApi({ vmCount, eventsPerSecond, snapshotDelayMs, failureChance }),
    simulation: true,
    allowsActions: false,
    description: `simulated inventory, ${vmCount} VMs, ~${eventsPerSecond} events/s`,
  };
}
