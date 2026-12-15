import { formatCount } from '../../format';
import { ALLOWED_ACTIONS, type Vm, type VmAction } from '../../types';
import type { MenuItem } from '../ContextMenu';
import { MAX_VMS_PER_ACTION, VM_ACTIONS } from './vmActions';

export interface VmMenuOptions {
  targets: Vm[];
  requestedVmIds: Record<string, true>;
  canShowNode: boolean;
  onAction: (action: VmAction) => void;
  onCopy: (text: string) => void;
  onShowNode: (vm: Vm) => void;
}

export function buildVmMenuItems({
  targets,
  requestedVmIds,
  canShowNode,
  onAction,
  onCopy,
  onShowNode,
}: VmMenuOptions): MenuItem[] {
  const single = targets.length === 1 ? targets[0] : null;
  const count = formatCount(targets.length);
  const allows = (action: VmAction) =>
    targets.length <= MAX_VMS_PER_ACTION &&
    targets.some((vm) => !requestedVmIds[vm.id] && ALLOWED_ACTIONS[vm.status].includes(action));

  const items: MenuItem[] = VM_ACTIONS.map(({ action, label, icon }) => ({
    id: action,
    label: single ? label : `${label} (${count})`,
    icon,
    disabled: !allows(action),
    onSelect: () => onAction(action),
  }));

  items.push(
    {
      id: 'copy-name',
      label: single ? 'Copy name' : `Copy ${count} names`,
      separatorBefore: true,
      onSelect: () => onCopy(targets.map((vm) => vm.name).join('\n')),
    },
    {
      id: 'copy-ip',
      label: single ? 'Copy IP address' : `Copy ${count} IP addresses`,
      onSelect: () => onCopy(targets.map((vm) => vm.ipAddress).join('\n')),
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
