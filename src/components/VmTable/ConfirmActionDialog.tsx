import { formatCount } from '../../format';
import { Dialog } from '../Dialog';
import type { ActionPlan } from './actionPlan';
import { VM_ACTIONS } from './vmActions';

const LISTED_NAMES = 10;

const CONSEQUENCES = {
  start: null,
  stop: 'The guest systems will shut down and their services will stop.',
  reboot: 'The guest systems will restart and their services will be interrupted.',
  forceStop:
    'This is like pulling the plug: the guest systems get no chance to save, and data can be lost. Use it when a normal shutdown does not work.',
};

interface ConfirmActionDialogProps {
  plan: ActionPlan;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionDialog({ plan, onConfirm, onCancel }: ConfirmActionDialogProps) {
  const { action, targets, skippedCount } = plan;
  const label = VM_ACTIONS.find((item) => item.action === action)?.label ?? action;
  const subject = targets.length === 1 ? targets[0].name : `${formatCount(targets.length)} virtual machines`;
  const consequence = CONSEQUENCES[action];

  return (
    <Dialog
      title={`${label} ${subject}?`}
      submitLabel={label}
      danger={action === 'forceStop'}
      onSubmit={onConfirm}
      onCancel={onCancel}
    >
      {consequence && <p className="dialog__text">{consequence}</p>}
      {targets.length > 1 && (
        <ul className="dialog__list">
          {targets.slice(0, LISTED_NAMES).map((vm) => (
            <li key={vm.id}>
              {vm.name} <span className="dialog__node">{vm.host}</span>
            </li>
          ))}
          {targets.length > LISTED_NAMES && <li>and {formatCount(targets.length - LISTED_NAMES)} more</li>}
        </ul>
      )}
      {skippedCount > 0 && (
        <p className="dialog__text dialog__text--muted">
          {formatCount(skippedCount)} selected {skippedCount === 1 ? 'machine is' : 'machines are'} skipped: the action
          does not apply to {skippedCount === 1 ? 'its' : 'their'} current state.
        </p>
      )}
    </Dialog>
  );
}
