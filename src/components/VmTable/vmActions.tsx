import type { ReactNode } from 'react';

import type { VmAction } from '../../types';
import { PowerIcon, RestartIcon, StopIcon } from '../Icons';

export const MAX_VMS_PER_ACTION = 1000;

export const VM_ACTIONS: readonly { action: VmAction; label: string; icon: ReactNode }[] = [
  { action: 'start', label: 'Power on', icon: <PowerIcon /> },
  { action: 'stop', label: 'Shut down', icon: <StopIcon /> },
  { action: 'reboot', label: 'Restart', icon: <RestartIcon /> },
];
