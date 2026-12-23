import './VmTable.css';

import {
  type ColumnDef,
  getCoreRowModel,
  getSortedRowModel,
  type OnChangeFn,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import { type KeyboardEvent, useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';

import { copyToClipboard } from '../../clipboard';
import { useLatest } from '../../hooks/useLatest';
import type { HistoryMode } from '../../hooks/useViewState';
import { useVmList } from '../../hooks/useVmList';
import { useAppSelector, useAppStore } from '../../store';
import { selectMaxVmsPerAction, selectReadOnly } from '../../store/permissions';
import type { Vm } from '../../types';
import { SORTABLE_COLUMNS, type SortableColumn, type ViewState } from '../../viewState';
import { ContextMenu, type MenuItem } from '../ContextMenu';
import { backupSortKey } from './backupFilter';
import { ConfirmActionDialog } from './ConfirmActionDialog';
import { GridFooter } from './GridFooter';
import { getGridCommand, getPageSize, includeIndex } from './gridNavigation';
import { GridHeader } from './GridHeader';
import { countTags } from './tagOptions';
import { useGridFocus } from './useGridFocus';
import { useRowSelection } from './useRowSelection';
import { useVmActions } from './useVmActions';
import { canRunAction } from './vmActions';
import { filterVms, matchesScope, scopeTitle } from './vmFilters';
import { buildVmMenuItems } from './vmMenuItems';
import { type RowClickModifiers, VmRow } from './VmRow';
import { VmToolbar } from './VmToolbar';

const ROW_HEIGHT = 32;
const HEADER_HEIGHT = 32;
const METRIC_SORT_REFRESH_MS = 1000;
const METRIC_COLUMNS = new Set<string>(['cpuUsage', 'memoryUsage']);

const columns: (ColumnDef<Vm> & { id: SortableColumn })[] = [
  { id: 'name', accessorKey: 'name', header: 'Name' },
  { id: 'status', accessorKey: 'status', header: 'State' },
  { id: 'host', accessorKey: 'host', header: 'Node' },
  { id: 'ipAddress', accessorKey: 'ipAddress', header: 'IP address', sortingFn: 'alphanumeric' },
  { id: 'os', accessorKey: 'os', header: 'Guest OS', sortingFn: 'alphanumeric' },
  {
    id: 'tags',
    accessorFn: (vm) => vm.tags.join(' ') || undefined,
    header: 'Tags',
    sortingFn: 'alphanumeric',
    sortUndefined: 'last',
  },
  { id: 'cpuUsage', accessorKey: 'cpuUsage', header: 'CPU' },
  { id: 'memoryUsage', accessorKey: 'memoryUsage', header: 'Memory' },
  {
    id: 'lastBackup',
    accessorFn: (vm) => backupSortKey(vm.lastBackup),
    header: 'Last backup',
    sortDescFirst: false,
    sortUndefined: 'last',
  },
];

const isSortable = (id: string): id is SortableColumn => (SORTABLE_COLUMNS as readonly string[]).includes(id);

function getEmptyMessage(loadStatus: string, loadError: string | null, inventoryLoaded: boolean, sourceReady: boolean) {
  if (inventoryLoaded) return 'No virtual machines match the current filters.';
  if (loadStatus === 'failed') return `Could not load the inventory: ${loadError}`;
  if (loadStatus === 'idle') return 'Connecting to the server…';
  if (loadStatus === 'loading') return 'Loading inventory…';
  if (!sourceReady) return 'Waiting for the first data from the virtualization platform…';
  return 'The inventory is empty. If you expected virtual machines here, check the permissions of the API token.';
}

interface MenuState {
  x: number;
  y: number;
  items: MenuItem[];
}

interface VmTableProps {
  view: ViewState;
  onViewChange: (patch: Partial<ViewState>, mode?: HistoryMode) => void;
}

export function VmTable({ view, onViewChange }: VmTableProps) {
  const store = useAppStore();
  const requestedVmIds = useAppSelector((state) => state.tasks.requestedVmIds);
  const readOnly = useAppSelector(selectReadOnly);
  const maxVmsPerAction = useAppSelector(selectMaxVmsPerAction);
  const { requestAction, pendingPlan, confirm, cancel } = useVmActions();
  const loadStatus = useAppSelector((state) => state.vms.loadStatus);
  const sourceReady = useAppSelector((state) => state.vms.source?.status === 'ok');
  const loadError = useAppSelector((state) => state.vms.error);

  const { scope, stateFilter, tag, backupFilter } = view;
  const deferredQuery = useDeferredValue(view.query);
  const { rowSelection, setRowSelection, toggle, selectOnly, selectRange, replace, add, clear } = useRowSelection();
  const [menu, setMenu] = useState<MenuState | null>(null);

  const sorting = useMemo<SortingState>(() => [{ id: view.sort.id, desc: view.sort.desc }], [view.sort]);
  const liveOrder = METRIC_COLUMNS.has(view.sort.id);
  const vms = useVmList(liveOrder ? METRIC_SORT_REFRESH_MS : null);
  const scoped = useMemo(() => vms.filter((vm) => matchesScope(vm, scope)), [vms, scope]);
  const filtered = useMemo(
    () => filterVms(scoped, { query: deferredQuery, stateFilter, tag, backupFilter }),
    [scoped, deferredQuery, stateFilter, tag, backupFilter],
  );
  const tagOptions = useMemo(() => countTags(scoped, tag), [scoped, tag]);

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const [first] = typeof updater === 'function' ? updater(sorting) : updater;
    if (first && isSortable(first.id)) onViewChange({ sort: { id: first.id, desc: first.desc } });
  };

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, rowSelection },
    onSortingChange,
    onRowSelectionChange: setRowSelection,
    getRowId: (vm) => vm.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableSortingRemoval: false,
  });

  const rows = table.getRowModel().rows;
  const gridRef = useRef<HTMLDivElement>(null);

  const { focusableIndex, activateRow, focusRow, restoreFocus } = useGridFocus(gridRef, rows);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => gridRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
    scrollMargin: HEADER_HEIGHT,
    scrollPaddingStart: HEADER_HEIGHT,
    getItemKey: (index) => rows[index].id,
    rangeExtractor: (range) => includeIndex(defaultRangeExtractor(range), focusableIndex),
  });

  const selectedVms = useMemo(
    () => rows.filter((row) => rowSelection[row.id]).map((row) => row.original),
    [rows, rowSelection],
  );
  const selectedIds = useMemo(() => selectedVms.map((vm) => vm.id), [selectedVms]);
  const allVisibleSelected = rows.length > 0 && selectedIds.length === rows.length;

  const latestRows = useLatest(rows);
  const onRowClick = useCallback(
    (id: string, { shiftKey, ctrlKey, metaKey }: RowClickModifiers) => {
      if (shiftKey) selectRange(latestRows.current, id);
      else if (ctrlKey || metaKey) toggle(id);
      else selectOnly(id);
    },
    [latestRows, selectOnly, selectRange, toggle],
  );

  const openVm = useCallback((id: string) => onViewChange({ vmId: id }, 'push'), [onViewChange]);

  const toggleTag = useCallback(
    (next: string) => onViewChange({ tag: next === tag ? null : next }),
    [onViewChange, tag],
  );

  const menuContext = useLatest({ selectedIds, requestedVmIds, scope, readOnly, maxVmsPerAction });

  const openMenu = useCallback(
    (id: string, x: number, y: number) => {
      const { selectedIds: selected, requestedVmIds: requested, scope: currentScope } = menuContext.current;
      const targetIds = selected.includes(id) ? selected : [id];
      if (!selected.includes(id)) selectOnly(id);

      const entities = store.getState().vms.entities;
      const items = buildVmMenuItems({
        targets: targetIds.map((targetId) => entities[targetId]).filter(Boolean),
        requestedVmIds: requested,
        readOnly: menuContext.current.readOnly,
        maxVmsPerAction: menuContext.current.maxVmsPerAction,
        canShowNode: currentScope.kind !== 'node',
        onAction: (action) => requestAction(targetIds, action),
        onOpen: (vm) => openVm(vm.id),
        onCopy: copyToClipboard,
        onShowNode: (vm) => onViewChange({ scope: { kind: 'node', cluster: vm.cluster, name: vm.host } }, 'push'),
      });

      setMenu({ x, y, items });
    },
    [menuContext, onViewChange, openVm, requestAction, selectOnly, store],
  );

  const closeMenu = useCallback(
    ({ restoreFocus: shouldRestoreFocus }: { restoreFocus: boolean }) => {
      setMenu(null);
      if (shouldRestoreFocus) restoreFocus();
    },
    [restoreFocus],
  );

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.getAttribute('role') !== 'row' || rows.length === 0) return;

    const pageSize = getPageSize(gridRef.current?.clientHeight ?? 0, HEADER_HEIGHT, ROW_HEIGHT);
    const command = getGridCommand(event, focusableIndex, rows.length, pageSize);
    if (!command) return;
    if (command.kind !== 'clear-selection') event.preventDefault();

    const currentId = rows[focusableIndex].id;

    switch (command.kind) {
      case 'move':
        if (command.extendSelection) add([currentId, rows[command.index].id]);
        virtualizer.scrollToIndex(command.index);
        focusRow(command.index);
        return;
      case 'toggle':
        toggle(currentId);
        return;
      case 'select-only':
        selectOnly(currentId);
        return;
      case 'select-all':
        replace(rows.map((row) => row.id));
        return;
      case 'clear-selection':
        clear();
        return;
      case 'open-menu': {
        const rect = target.getBoundingClientRect();
        openMenu(currentId, rect.left + 48, rect.bottom);
      }
    }
  };

  return (
    <section className="vm-table" aria-labelledby="vm-table-title">
      <div className="content__header">
        <h1 id="vm-table-title" className="content__title">
          {scopeTitle(scope)}
        </h1>
        <span className="content__subtitle">Virtual machines</span>
      </div>

      <VmToolbar
        readOnly={readOnly}
        isActionAvailable={(action) => canRunAction(selectedVms, requestedVmIds, action, maxVmsPerAction)}
        stateFilter={stateFilter}
        tag={tag}
        tagOptions={tagOptions}
        backupFilter={backupFilter}
        showBackupFilter={backupFilter !== 'all' || vms.some((vm) => vm.lastBackup !== 'unknown')}
        query={view.query}
        onAction={(action) => requestAction(selectedIds, action)}
        onStateFilterChange={(value) => onViewChange({ stateFilter: value })}
        onTagChange={(value) => onViewChange({ tag: value })}
        onBackupFilterChange={(value) => onViewChange({ backupFilter: value })}
        onQueryChange={(query) => onViewChange({ query })}
      />

      <div
        ref={gridRef}
        className="grid"
        role="grid"
        aria-labelledby="vm-table-title"
        aria-rowcount={rows.length + 1}
        aria-multiselectable
        onKeyDown={onGridKeyDown}
        onScroll={menu ? () => closeMenu({ restoreFocus: false }) : undefined}
      >
        <GridHeader
          headers={table.getHeaderGroups()[0].headers}
          height={HEADER_HEIGHT}
          allSelected={allVisibleSelected}
          someSelected={selectedIds.length > 0}
          onToggleAll={() => (allVisibleSelected ? clear() : replace(rows.map((row) => row.id)))}
        />

        <div role="rowgroup" className="grid__body" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const id = rows[item.index].id;
            return (
              <VmRow
                key={id}
                id={id}
                index={item.index}
                offset={item.start - HEADER_HEIGHT}
                selected={rowSelection[id] === true}
                requested={requestedVmIds[id] === true}
                activeTag={tag}
                focusable={item.index === focusableIndex}
                onToggle={toggle}
                onRowClick={onRowClick}
                onFocusRow={activateRow}
                onOpenMenu={openMenu}
                onOpenVm={openVm}
                onTagSelect={toggleTag}
              />
            );
          })}
        </div>

        {rows.length === 0 && (
          <p className="grid__empty">{getEmptyMessage(loadStatus, loadError, vms.length > 0, sourceReady)}</p>
        )}
      </div>

      <GridFooter
        selectedCount={selectedIds.length}
        shownCount={rows.length}
        totalCount={scoped.length}
        actionLimit={readOnly ? null : maxVmsPerAction}
        liveOrder={liveOrder}
        onClearSelection={clear}
      />

      {pendingPlan && <ConfirmActionDialog plan={pendingPlan} onConfirm={confirm} onCancel={cancel} />}

      {menu && (
        <ContextMenu label="Virtual machine actions" x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} />
      )}
    </section>
  );
}
