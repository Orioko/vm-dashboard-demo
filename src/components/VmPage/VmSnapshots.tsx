import './VmSnapshots.css';

import { useState } from 'react';

import { useRemote } from '../../hooks/useRemote';
import { useAppDispatch, useAppSelector } from '../../store';
import { runSnapshot } from '../../store/tasksSlice';
import type { Snapshot, SnapshotRequest, Vm, VmSnapshotList } from '../../types';
import { Dialog } from '../Dialog';
import { CameraIcon } from '../Icons';
import { formatDateTime } from './format';
import { RollBackDialog } from './RollBackDialog';
import { TakeSnapshotDialog } from './TakeSnapshotDialog';
import { useSnapshotTasks } from './useSnapshotTasks';

type OpenDialog = { kind: 'take' } | { kind: 'rollback' | 'delete'; snapshot: Snapshot };

interface VmSnapshotsProps {
  vm: Vm;
  vmPath: string;
  readOnly: boolean;
}

function whyDisabled({ supported, permitted }: VmSnapshotList) {
  if (!permitted) return 'To take and roll back snapshots, the API token needs the VM.Snapshot privilege.';
  if (!supported) return 'The storage of this machine does not support snapshots.';
  return null;
}

export function VmSnapshots({ vm, vmPath, readOnly }: VmSnapshotsProps) {
  const dispatch = useAppDispatch();
  const requested = useAppSelector((state) => state.tasks.requestedVmIds[vm.id] === true);
  const { busy, finishedKey } = useSnapshotTasks(vm.id);
  const { data, error } = useRemote<VmSnapshotList>(`${vmPath}/snapshots`, {
    refreshMs: 60_000,
    refreshKey: finishedKey,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  const locked = busy || requested;
  const canManage = !readOnly && data?.permitted === true;
  const problem = data && !readOnly ? whyDisabled(data) : null;
  const close = () => setDialog(null);
  const run = (request: SnapshotRequest) => {
    void dispatch(runSnapshot(request));
    close();
  };

  return (
    <section aria-labelledby="vm-snapshots-title">
      <div className="vm-page__section-head">
        <h2 id="vm-snapshots-title" className="vm-page__section-title">
          Snapshots
        </h2>
        {canManage && (
          <button
            type="button"
            className="tool-button"
            disabled={locked || !data.supported}
            onClick={() => setDialog({ kind: 'take' })}
          >
            <CameraIcon />
            Take snapshot
          </button>
        )}
      </div>

      {error && (
        <p className="vm-page__error" role="alert">
          Could not load the snapshots: {error}
        </p>
      )}
      {!data && !error && <p className="vm-page__muted">Loading snapshots…</p>}
      {problem && <p className="vm-page__muted">{problem}</p>}
      {data?.items.length === 0 && !problem && <p className="vm-page__muted">No snapshots.</p>}

      {data && data.items.length > 0 && (
        <div className="snapshots">
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Taken</th>
                <th scope="col">Memory</th>
                <th scope="col">Description</th>
                {canManage && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((snapshot) => (
                <tr key={snapshot.name}>
                  <th scope="row">
                    {snapshot.name}
                    {snapshot.current && (
                      <span className="snapshots__current" title="The present state of the machine is based on it">
                        current
                      </span>
                    )}
                  </th>
                  <td>{snapshot.createdAt === null ? '—' : formatDateTime(snapshot.createdAt)}</td>
                  <td>{snapshot.withMemory ? 'Yes' : 'No'}</td>
                  <td className="snapshots__description">{snapshot.description ?? '—'}</td>
                  {canManage && (
                    <td>
                      <button
                        type="button"
                        className="tool-button"
                        aria-label={`Roll back to ${snapshot.name}`}
                        disabled={locked}
                        onClick={() => setDialog({ kind: 'rollback', snapshot })}
                      >
                        Roll back
                      </button>
                      <button
                        type="button"
                        className="tool-button"
                        aria-label={`Delete ${snapshot.name}`}
                        disabled={locked}
                        onClick={() => setDialog({ kind: 'delete', snapshot })}
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'take' && (
        <TakeSnapshotDialog
          vm={vm}
          snapshots={data?.items ?? []}
          onSubmit={(snapshot) => run({ operation: 'create', vmId: vm.id, ...snapshot })}
          onCancel={close}
        />
      )}
      {dialog?.kind === 'rollback' && (
        <RollBackDialog
          vm={vm}
          snapshot={dialog.snapshot}
          onSubmit={(start) => run({ operation: 'rollback', vmId: vm.id, name: dialog.snapshot.name, start })}
          onCancel={close}
        />
      )}
      {dialog?.kind === 'delete' && (
        <Dialog
          title={`Delete snapshot ${dialog.snapshot.name}?`}
          submitLabel="Delete"
          danger
          onSubmit={() => run({ operation: 'delete', vmId: vm.id, name: dialog.snapshot.name })}
          onCancel={close}
        >
          <p className="dialog__text">
            {vm.name} itself does not change, but it can no longer return to this state. This cannot be undone.
          </p>
        </Dialog>
      )}
    </section>
  );
}
