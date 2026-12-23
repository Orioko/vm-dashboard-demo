const ACTIONS = new Set(['start', 'stop', 'reboot', 'forceStop']);

export function parseActionRequest(body, maxVms) {
  const vmIds = body?.vmIds;
  const valid =
    ACTIONS.has(body?.action) &&
    Array.isArray(vmIds) &&
    vmIds.length > 0 &&
    vmIds.every((id) => typeof id === 'string');

  if (!valid) return { error: 'Expected { "action": "start" | "stop" | "reboot" | "forceStop", "vmIds": string[] }' };
  if (vmIds.length > maxVms) return { error: `At most ${maxVms} VMs per action` };
  return { action: body.action, vmIds: [...new Set(vmIds)] };
}
