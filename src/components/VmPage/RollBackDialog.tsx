import { useState } from 'react';

import type { Snapshot, Vm } from '../../types';
import { Dialog } from '../Dialog';
import { formatDateTime } from './format';

interface RollBackDialogProps {
  vm: Vm;
  snapshot: Snapshot;
  onSubmit: (start: boolean) => void;
  onCancel: () => void;
}

export function RollBackDialog({ vm, snapshot, onSubmit, onCancel }: RollBackDialogProps) {
  const running = vm.status === 'running';
  const [start, setStart] = useState(running);
  const moment = snapshot.createdAt === null ? 'the snapshot' : formatDateTime(snapshot.createdAt);

  return (
    <Dialog
      title={`Roll back ${vm.name} to ${snapshot.name}?`}
      submitLabel="Roll back"
      danger
      onSubmit={() => onSubmit(start && !snapshot.withMemory)}
      onCancel={onCancel}
    >
      <p className="dialog__text">
        The disks and the configuration return to {moment}. Everything written since then is lost for good.
      </p>
      {running && <p className="dialog__text">The machine is powered off for this, without a normal shutdown.</p>}
      {snapshot.withMemory ? (
        <p className="dialog__text">It then continues from the saved memory.</p>
      ) : (
        <label className="dialog__check">
          <input type="checkbox" checked={start} onChange={(event) => setStart(event.target.checked)} />
          Power on afterwards
        </label>
      )}
    </Dialog>
  );
}
