import { formatCount } from '../../format';
import type { Vm, VmAction } from '../../types';
import type { MenuItem } from '../ContextMenu';
import { canRunAction, VM_ACTIONS } from './vmActions';

export interface VmMenuOptions {
  targets: Vm[];
  requestedVmIds: Record<string, true>;
  readOnly: boolean;
  maxVmsPerAction: number;
  canShowNode: boolean;
  onAction: (action: VmAction) => void;
  onOpen: (vm: Vm) => void;
  onCopy: (text: string) => void;
  onShowNode: (vm: Vm) => void;
}

export function buildVmMenuItems({
  targets,
  requestedVmIds,
  readOnly,
  maxVmsPerAction,
  canShowNode,
  onAction,
  onOpen,
  onCopy,
  onShowNode,
}: VmMenuOptions): MenuItem[] {
  const single = targets.length === 1 ? targets[0] : null;
  const count = formatCount(targets.length);

  const addresses = targets.flatMap((vm) => vm.ipAddress ?? []);

  const items: MenuItem[] = readOnly
    ? []
    : VM_ACTIONS.map(({ action, label, icon }) => ({
        id: action,
        label: single ? label : `${label} (${count})`,
        icon,
        disabled: !canRunAction(targets, requestedVmIds, action, maxVmsPerAction),
        onSelect: () => onAction(action),
      }));

  if (single) {
    items.push({
      id: 'open',
      label: 'Open details',
      separatorBefore: !readOnly,
      onSelect: () => onOpen(single),
    });
  }

  items.push(
    {
      id: 'copy-name',
      label: single ? 'Copy name' : `Copy ${count} names`,
      separatorBefore: single !== null || !readOnly,
      onSelect: () => onCopy(targets.map((vm) => vm.name).join('\n')),
    },
    {
      id: 'copy-ip',
      label: single ? 'Copy IP address' : `Copy ${formatCount(addresses.length)} IP addresses`,
      disabled: addresses.length === 0,
      onSelect: () => onCopy(addresses.join('\n')),
    },
  );

  if (single && canShowNode) {
    items.push({
      id: 'show-node',
      label: `Show node ${single.host}`,
      separatorBefore: true,
      onSelect: () => onShowNode(single),
    });
  }

  return items;
}
