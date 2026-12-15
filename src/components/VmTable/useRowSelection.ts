import type { RowSelectionState } from '@tanstack/react-table';
import { useCallback, useState } from 'react';

const toSelection = (ids: string[]): RowSelectionState => Object.fromEntries(ids.map((id) => [id, true]));

export function useRowSelection() {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const toggle = useCallback((id: string) => {
    setRowSelection((previous) => {
      const next = { ...previous };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }, []);

  const selectOnly = useCallback((id: string) => setRowSelection({ [id]: true }), []);
  const replace = useCallback((ids: string[]) => setRowSelection(toSelection(ids)), []);
  const add = useCallback((ids: string[]) => setRowSelection((previous) => ({ ...previous, ...toSelection(ids) })), []);
  const clear = useCallback(() => setRowSelection({}), []);

  return { rowSelection, setRowSelection, toggle, selectOnly, replace, add, clear };
}
