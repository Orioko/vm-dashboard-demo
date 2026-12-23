import './VmPage.css';

import { useEffect, useRef } from 'react';

import { useAppSelector } from '../../store';
import { selectReadOnly } from '../../store/permissions';
import { selectVmById } from '../../store/vmsSlice';
import { ArrowLeftIcon } from '../Icons';
import { VmState } from '../VmState';
import { ConfirmActionDialog } from '../VmTable/ConfirmActionDialog';
import { useVmActions } from '../VmTable/useVmActions';
import { canRunAction, VM_ACTIONS } from '../VmTable/vmActions';
import { VmFacts } from './VmFacts';
import { VmMetrics } from './VmMetrics';
import { VmSnapshots } from './VmSnapshots';

interface VmPageProps {
  vmId: string;
  onClose: () => void;
  onTagSelect: (tag: string) => void;
}

export function VmPage({ vmId, onClose, onTagSelect }: VmPageProps) {
  const vm = useAppSelector((state) => selectVmById(state, vmId));
  const loaded = useAppSelector((state) => state.vms.loadStatus === 'ready');
  const requestedVmIds = useAppSelector((state) => state.tasks.requestedVmIds);
  const readOnly = useAppSelector(selectReadOnly);
  const { requestAction, pendingPlan, confirm, cancel } = useVmActions();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const vmPath = `/api/vms/${encodeURIComponent(vmId)}`;

  useEffect(() => titleRef.current?.focus(), []);

  return (
    <article className="vm-page" aria-labelledby="vm-page-title">
      <button type="button" className="vm-page__back" onClick={onClose}>
        <ArrowLeftIcon />
        Virtual machines
      </button>

      <div className="vm-page__head">
        <h1 id="vm-page-title" ref={titleRef} tabIndex={-1} className="content__title">
          {vm?.name ?? vmId}
        </h1>
        {vm && <VmState status={vm.status} requested={requestedVmIds[vmId] === true} />}
        {vm && !readOnly && (
          <div className="vm-page__actions" role="toolbar" aria-label="Machine actions">
            {VM_ACTIONS.map(({ action, label, icon }) => (
              <button
                key={action}
                type="button"
                className="tool-button"
                disabled={!canRunAction([vm], requestedVmIds, action, 1)}
                onClick={() => requestAction([vmId], action)}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!vm && (
        <p className="vm-page__muted">
          {loaded ? 'This machine is not in the inventory. It may have been removed.' : 'Loading inventory…'}
        </p>
      )}
      {vm && (
        <>
          <VmFacts vm={vm} vmPath={vmPath} onTagSelect={onTagSelect} />
          <VmSnapshots vm={vm} vmPath={vmPath} readOnly={readOnly} />
          <VmMetrics vmPath={vmPath} />
        </>
      )}

      {pendingPlan && <ConfirmActionDialog plan={pendingPlan} onConfirm={confirm} onCancel={cancel} />}
    </article>
  );
}
