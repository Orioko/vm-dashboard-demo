export type GridCommand =
  | { kind: 'move'; index: number; extendSelection: boolean }
  | { kind: 'toggle' }
  | { kind: 'select-only' }
  | { kind: 'select-all' }
  | { kind: 'clear-selection' }
  | { kind: 'open-menu' };

export interface GridKey {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

export function getGridCommand(
  input: GridKey,
  current: number,
  rowCount: number,
  pageSize: number,
): GridCommand | null {
  const move = (index: number): GridCommand => ({
    kind: 'move',
    index: Math.max(0, Math.min(rowCount - 1, index)),
    extendSelection: input.shiftKey && (input.key === 'ArrowDown' || input.key === 'ArrowUp'),
  });

  switch (input.key) {
    case 'ArrowDown':
      return move(current + 1);
    case 'ArrowUp':
      return move(current - 1);
    case 'PageDown':
      return move(current + pageSize);
    case 'PageUp':
      return move(current - pageSize);
    case 'Home':
      return move(0);
    case 'End':
      return move(rowCount - 1);
    case ' ':
      return { kind: 'toggle' };
    case 'Enter':
      return { kind: 'select-only' };
    case 'Escape':
      return { kind: 'clear-selection' };
    case 'a':
    case 'A':
      return input.ctrlKey || input.metaKey ? { kind: 'select-all' } : null;
    case 'ContextMenu':
      return { kind: 'open-menu' };
    case 'F10':
      return input.shiftKey ? { kind: 'open-menu' } : null;
    default:
      return null;
  }
}

export interface ActiveRow {
  id: string;
  index: number;
}

export function resolveActiveIndex(rows: readonly { id: string }[], active: ActiveRow | null) {
  if (!active || rows.length === 0) return Math.min(0, rows.length - 1);
  if (rows[active.index]?.id === active.id) return active.index;

  const moved = rows.findIndex((row) => row.id === active.id);
  return moved === -1 ? Math.min(active.index, rows.length - 1) : moved;
}

export function getRangeIds(rows: readonly { id: string }[], anchorId: string, targetId: string) {
  const anchor = rows.findIndex((row) => row.id === anchorId);
  const target = rows.findIndex((row) => row.id === targetId);
  if (anchor === -1 || target === -1) return [targetId];

  return rows.slice(Math.min(anchor, target), Math.max(anchor, target) + 1).map((row) => row.id);
}

export function includeIndex(indexes: number[], index: number) {
  if (index < 0 || indexes.includes(index)) return indexes;
  return [...indexes, index].sort((a, b) => a - b);
}

export function getPageSize(viewportHeight: number, headerHeight: number, rowHeight: number) {
  return Math.max(1, Math.floor((viewportHeight - headerHeight) / rowHeight) - 1);
}
