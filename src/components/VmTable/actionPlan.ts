import { ALLOWED_ACTIONS, type Vm, type VmAction } from '../../types';

export interface ActionPlan {
  action: VmAction;
  targets: Vm[];
  skippedCount: number;
}

export function planAction(vms: Vm[], requestedVmIds: Record<string, true>, action: VmAction): ActionPlan {
  const targets = vms.filter((vm) => !requestedVmIds[vm.id] && ALLOWED_ACTIONS[vm.status].includes(action));
  return { action, targets, skippedCount: vms.length - targets.length };
}

export const needsConfirmation = ({ action, targets }: ActionPlan) => targets.length > 1 || action !== 'start';
