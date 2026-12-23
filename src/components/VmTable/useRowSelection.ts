import type { RowSelectionState } from '@tanstack/react-table';
import { useCallback, useRef, useState } from 'react';

import { getRangeIds } from './gridNavigation';

const toSelection = (ids: string[]): RowSelectionState => Object.fromEntries(ids.map((id) => [id, true]));

export function useRowSelection() {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const anchorRef = useRef<string | null>(null);

  const toggle = useCallback((id: string) => {
    anchorRef.current = id;
    setRowSelection((previous) => {
      const next = { ...previous };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }, []);

  const selectOnly = useCallback((id: string) => {
    anchorRef.current = id;
    setRowSelection({ [id]: true });
  }, []);

  const selectRange = useCallback((rows: readonly { id: string }[], id: string) => {
    anchorRef.current ??= id;
    setRowSelection(toSelection(getRangeIds(rows, anchorRef.current, id)));
  }, []);

  const replace = useCallback((ids: string[]) => setRowSelection(toSelection(ids)), []);
  const add = useCallback((ids: string[]) => setRowSelection((previous) => ({ ...previous, ...toSelection(ids) })), []);

  const clear = useCallback(() => {
    anchorRef.current = null;
    setRowSelection({});
  }, []);

  return { rowSelection, setRowSelection, toggle, selectOnly, selectRange, replace, add, clear };
}
