import { memo, type MouseEvent, useEffect } from 'react';

import { metrics } from '../../metrics';
import { useAppSelector } from '../../store';
import { BackupAge } from '../BackupAge';
import { TagList } from '../TagList';
import { UsageBar } from '../UsageBar';
import { VmState } from '../VmState';

export type RowClickModifiers = Pick<MouseEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>;

interface VmRowProps {
  id: string;
  index: number;
  offset: number;
  selected: boolean;
  requested: boolean;
  activeTag: string | null;
  focusable: boolean;
  onToggle: (id: string) => void;
  onRowClick: (id: string, modifiers: RowClickModifiers) => void;
  onFocusRow: (id: string, index: number) => void;
  onOpenMenu: (id: string, x: number, y: number) => void;
  onOpenVm: (id: string) => void;
  onTagSelect: (tag: string) => void;
}

const formatMemory = (mb: number) => `of ${Number((mb / 1024).toFixed(1))} GB`;

export const VmRow = memo(function VmRow({
  id,
  index,
  offset,
  selected,
  requested,
  activeTag,
  focusable,
  onToggle,
  onRowClick,
  onFocusRow,
  onOpenMenu,
  onOpenVm,
  onTagSelect,
}: VmRowProps) {
  const vm = useAppSelector((state) => state.vms.entities[id]);

  useEffect(() => {
    metrics.rowCommits += 1;
  });

  if (!vm) return null;

  return (
    <div
      role="row"
      aria-rowindex={index + 2}
      aria-selected={selected}
      tabIndex={focusable ? 0 : -1}
      data-row-id={id}
      className={`grid__row${selected ? ' grid__row--selected' : ''}`}
      style={{ transform: `translateY(${offset}px)` }}
      onMouseDown={(event) => {
        if (!event.shiftKey) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
      }}
      onClick={(event) => onRowClick(id, event)}
      onDoubleClick={() => onOpenVm(id)}
      onFocus={() => onFocusRow(id, index)}
      onContextMenu={(event) => {
        event.preventDefault();
        onOpenMenu(id, event.clientX, event.clientY);
      }}
    >
      <div role="gridcell" className="grid__cell grid__cell--check">
        <input
          type="checkbox"
          tabIndex={-1}
          checked={selected}
          aria-label={`Select ${vm.name}`}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onChange={() => onToggle(id)}
        />
      </div>
      <div role="gridcell" className="grid__cell grid__cell--name">
        <button
          type="button"
          tabIndex={-1}
          className="grid__open"
          onClick={(event) => {
            event.stopPropagation();
            onOpenVm(id);
          }}
        >
          {vm.name}
        </button>
      </div>
      <div role="gridcell" className="grid__cell">
        <VmState status={vm.status} requested={requested} />
      </div>
      <div role="gridcell" className="grid__cell">
        {vm.host}
      </div>
      <div role="gridcell" className="grid__cell grid__cell--mono">
        {vm.ipAddress ?? '—'}
      </div>
      <div role="gridcell" className="grid__cell grid__cell--muted">
        {vm.os ?? '—'}
      </div>
      <div role="gridcell" className="grid__cell">
        <TagList tags={vm.tags} activeTag={activeTag} limit={2} tabIndex={-1} onSelect={onTagSelect} />
      </div>
      <div role="gridcell" className="grid__cell">
        <UsageBar value={vm.cpuUsage} label={`CPU usage of ${vm.name}`} />
      </div>
      <div role="gridcell" className="grid__cell">
        <UsageBar value={vm.memoryUsage} label={`Memory usage of ${vm.name}`} detail={formatMemory(vm.memoryMb)} />
      </div>
      <div role="gridcell" className="grid__cell">
        <BackupAge lastBackup={vm.lastBackup} />
      </div>
    </div>
  );
});
