import { useState } from 'react';

import type { Snapshot, Vm } from '../../types';
import { Dialog } from '../Dialog';
import { SNAPSHOT_NAME_PATTERN, snapshotNameError, suggestSnapshotName } from './snapshotName';

interface TakeSnapshotDialogProps {
  vm: Vm;
  snapshots: readonly Snapshot[];
  onSubmit: (snapshot: { name: string; description: string; withMemory: boolean }) => void;
  onCancel: () => void;
}

export function TakeSnapshotDialog({ vm, snapshots, onSubmit, onCancel }: TakeSnapshotDialogProps) {
  const [name, setName] = useState(() => suggestSnapshotName(new Date()));
  const [description, setDescription] = useState('');
  const [withMemory, setWithMemory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSaveMemory = vm.status === 'running' && !vm.id.startsWith('lxc/');

  const submit = () => {
    const problem = snapshotNameError(name, snapshots);
    setError(problem);
    if (!problem) onSubmit({ name, description: description.trim(), withMemory: withMemory && canSaveMemory });
  };

  return (
    <Dialog
      title={`Take a snapshot of ${vm.name}`}
      submitLabel="Take snapshot"
      focusCancel={false}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <p className="dialog__text">
        A snapshot lets you return to the present state. It is kept next to the disks, so it does not replace a backup.
      </p>
      <label className="dialog__label">
        Name
        <input
          className="field"
          value={name}
          onChange={(event) => setName(event.target.value)}
          pattern={SNAPSHOT_NAME_PATTERN}
          title='2 to 40 letters, digits, "-" or "_", starting with a letter'
          autoComplete="off"
          spellCheck={false}
          required
        />
      </label>
      {error && (
        <p className="dialog__error" role="alert">
          {error}
        </p>
      )}
      <label className="dialog__label">
        Description (optional)
        <input
          className="field"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={1000}
        />
      </label>
      {canSaveMemory && (
        <label className="dialog__check">
          <input type="checkbox" checked={withMemory} onChange={(event) => setWithMemory(event.target.checked)} />
          Include the memory, so that a rollback continues from a running system
        </label>
      )}
    </Dialog>
  );
}
