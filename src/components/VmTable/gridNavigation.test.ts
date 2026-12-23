import { describe, expect, it } from 'vitest';

import {
  getRangeIds,
  includeIndex,
  resolveActiveIndex,
  getGridCommand,
  getPageSize,
  type GridKey,
} from './gridNavigation';

const press = (key: string, modifiers: Partial<GridKey> = {}): GridKey => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  ...modifiers,
});

describe('getGridCommand', () => {
  it('moves the focus and clamps it to the list', () => {
    expect(getGridCommand(press('ArrowDown'), 4, 10, 5)).toEqual({ kind: 'move', index: 5, extendSelection: false });
    expect(getGridCommand(press('ArrowUp'), 0, 10, 5)).toEqual({ kind: 'move', index: 0, extendSelection: false });
    expect(getGridCommand(press('PageDown'), 8, 10, 5)).toEqual({ kind: 'move', index: 9, extendSelection: false });
    expect(getGridCommand(press('PageUp'), 3, 10, 5)).toEqual({ kind: 'move', index: 0, extendSelection: false });
    expect(getGridCommand(press('End'), 0, 10, 5)).toEqual({ kind: 'move', index: 9, extendSelection: false });
    expect(getGridCommand(press('Home'), 7, 10, 5)).toEqual({ kind: 'move', index: 0, extendSelection: false });
  });

  it('extends the selection only for Shift with vertical arrows', () => {
    expect(getGridCommand(press('ArrowDown', { shiftKey: true }), 1, 10, 5)).toMatchObject({ extendSelection: true });
    expect(getGridCommand(press('PageDown', { shiftKey: true }), 1, 10, 5)).toMatchObject({ extendSelection: false });
  });

  it('selects all only with Ctrl or Cmd', () => {
    expect(getGridCommand(press('a'), 0, 10, 5)).toBeNull();
    expect(getGridCommand(press('a', { ctrlKey: true }), 0, 10, 5)).toEqual({ kind: 'select-all' });
    expect(getGridCommand(press('A', { metaKey: true }), 0, 10, 5)).toEqual({ kind: 'select-all' });
  });

  it('opens the context menu with the Menu key or Shift+F10', () => {
    expect(getGridCommand(press('ContextMenu'), 0, 10, 5)).toEqual({ kind: 'open-menu' });
    expect(getGridCommand(press('F10', { shiftKey: true }), 0, 10, 5)).toEqual({ kind: 'open-menu' });
    expect(getGridCommand(press('F10'), 0, 10, 5)).toBeNull();
  });

  it('ignores keys the grid does not handle', () => {
    expect(getGridCommand(press('Tab'), 0, 10, 5)).toBeNull();
  });
});

describe('getPageSize', () => {
  it('keeps one row of context when paging', () => {
    expect(getPageSize(352, 32, 32)).toBe(9);
  });

  it('never returns less than one row', () => {
    expect(getPageSize(0, 32, 32)).toBe(1);
  });
});

const rowsOf = (...ids: string[]) => ids.map((id) => ({ id }));

describe('resolveActiveIndex', () => {
  it('starts at the first row and reports no row for an empty list', () => {
    expect(resolveActiveIndex(rowsOf('a', 'b'), null)).toBe(0);
    expect(resolveActiveIndex([], null)).toBe(-1);
    expect(resolveActiveIndex([], { id: 'a', index: 3 })).toBe(-1);
  });

  it('follows the row when a live sort moves it', () => {
    expect(resolveActiveIndex(rowsOf('b', 'c', 'a'), { id: 'a', index: 0 })).toBe(2);
  });

  it('stays near the old position when the row is filtered out', () => {
    expect(resolveActiveIndex(rowsOf('b', 'c'), { id: 'a', index: 1 })).toBe(1);
    expect(resolveActiveIndex(rowsOf('b', 'c'), { id: 'a', index: 9 })).toBe(1);
  });
});

describe('getRangeIds', () => {
  const rows = rowsOf('a', 'b', 'c', 'd');

  it('selects everything between the anchor and the target in either direction', () => {
    expect(getRangeIds(rows, 'b', 'd')).toEqual(['b', 'c', 'd']);
    expect(getRangeIds(rows, 'c', 'a')).toEqual(['a', 'b', 'c']);
  });

  it('selects only the target when the anchor is no longer in the list', () => {
    expect(getRangeIds(rows, 'gone', 'c')).toEqual(['c']);
  });
});

describe('includeIndex', () => {
  it('keeps the focusable row rendered when it is outside the visible range', () => {
    expect(includeIndex([10, 11], 2)).toEqual([2, 10, 11]);
    expect(includeIndex([10, 11], 11)).toEqual([10, 11]);
    expect(includeIndex([], -1)).toEqual([]);
  });
});
