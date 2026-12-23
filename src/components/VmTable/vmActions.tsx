import type { ReactNode } from 'react';

import type { Vm, VmAction } from '../../types';
import { BoltIcon, PowerIcon, RestartIcon, StopIcon } from '../Icons';
import { planAction } from './actionPlan';

export const VM_ACTIONS: readonly { action: VmAction; label: string; icon: ReactNode }[] = [
  { action: 'start', label: 'Power on', icon: <PowerIcon /> },
  { action: 'stop', label: 'Shut down', icon: <StopIcon /> },
  { action: 'reboot', label: 'Restart', icon: <RestartIcon /> },
  { action: 'forceStop', label: 'Force stop', icon: <BoltIcon /> },
];

export function canRunAction(vms: Vm[], requestedVmIds: Record<string, true>, action: VmAction, maxVms: number) {
  return vms.length <= maxVms && planAction(vms, requestedVmIds, action).targets.length > 0;
}
