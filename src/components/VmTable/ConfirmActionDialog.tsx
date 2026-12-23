import './ConfirmActionDialog.css';

import { useLayoutEffect, useRef } from 'react';

import { formatCount } from '../../format';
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { action, targets, skippedCount } = plan;
  const label = VM_ACTIONS.find((item) => item.action === action)?.label ?? action;
  const subject = targets.length === 1 ? targets[0].name : `${formatCount(targets.length)} virtual machines`;
  const consequence = CONSEQUENCES[action];

  // The dialog has to be closed before it leaves the page, otherwise the browser does not restore the focus.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="confirm"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="confirm-title" className="confirm__title">
        {label} {subject}?
      </h2>
      {consequence && <p className="confirm__text">{consequence}</p>}
      {targets.length > 1 && (
        <ul className="confirm__list">
          {targets.slice(0, LISTED_NAMES).map((vm) => (
            <li key={vm.id}>
              {vm.name} <span className="confirm__node">{vm.host}</span>
            </li>
          ))}
          {targets.length > LISTED_NAMES && <li>and {formatCount(targets.length - LISTED_NAMES)} more</li>}
        </ul>
      )}
      {skippedCount > 0 && (
        <p className="confirm__text confirm__text--muted">
          {formatCount(skippedCount)} selected {skippedCount === 1 ? 'machine is' : 'machines are'} skipped: the action
          does not apply to {skippedCount === 1 ? 'its' : 'their'} current state.
        </p>
      )}
      <div className="confirm__buttons">
        <button type="button" className="confirm__button" autoFocus onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`confirm__button confirm__button--${action === 'forceStop' ? 'danger' : 'primary'}`}
          onClick={onConfirm}
        >
          {label}
        </button>
      </div>
    </dialog>
  );
}
