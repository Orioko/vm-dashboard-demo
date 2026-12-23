import { type RefObject, useCallback, useMemo, useState } from 'react';

import { useLatest } from '../../hooks/useLatest';
import { type ActiveRow, resolveActiveIndex } from './gridNavigation';

const FOCUS_ATTEMPTS = 5;

export function useGridFocus(gridRef: RefObject<HTMLElement | null>, rows: readonly { id: string }[]) {
  const [activeRow, setActiveRow] = useState<ActiveRow | null>(null);
  const focusableIndex = useMemo(() => resolveActiveIndex(rows, activeRow), [rows, activeRow]);
  const latestId = useLatest(rows[focusableIndex]?.id);

  const rowElement = useCallback(
    (id: string) => gridRef.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`) ?? null,
    [gridRef],
  );

  const activateRow = useCallback((id: string, index: number) => setActiveRow({ id, index }), []);

  const focusRow = (index: number) => {
    const { id } = rows[index];
    activateRow(id, index);

    let attempts = 0;
    const tryFocus = () => {
      const active = document.activeElement;
      if (active && active !== document.body && !gridRef.current?.contains(active)) return;

      const element = rowElement(id);
      if (element) element.focus({ preventScroll: true });
      else if (attempts++ < FOCUS_ATTEMPTS) requestAnimationFrame(tryFocus);
    };
    requestAnimationFrame(tryFocus);
  };

  const restoreFocus = useCallback(() => {
    requestAnimationFrame(() => {
      if (latestId.current) rowElement(latestId.current)?.focus({ preventScroll: true });
    });
  }, [rowElement, latestId]);

  return { focusableIndex, activateRow, focusRow, restoreFocus };
}
