import { type RefObject, useCallback, useState } from 'react';

import { useLatest } from '../../hooks/useLatest';

const FOCUS_ATTEMPTS = 5;

export function useGridFocus(
  gridRef: RefObject<HTMLElement | null>,
  rowCount: number,
  scrollToIndex: (index: number) => void,
) {
  const [activeIndex, setActiveIndex] = useState(0);
  const focusableIndex = Math.min(activeIndex, rowCount - 1);
  const latestIndex = useLatest(focusableIndex);

  const rowElement = useCallback(
    (index: number) => gridRef.current?.querySelector<HTMLElement>(`[role="row"][data-row-index="${index}"]`) ?? null,
    [gridRef],
  );

  const focusRow = (index: number) => {
    setActiveIndex(index);
    scrollToIndex(index);

    let attempts = 0;
    const tryFocus = () => {
      const active = document.activeElement;
      if (active && active !== document.body && !gridRef.current?.contains(active)) return;

      const element = rowElement(index);
      if (element) element.focus({ preventScroll: true });
      else if (attempts++ < FOCUS_ATTEMPTS) requestAnimationFrame(tryFocus);
    };
    requestAnimationFrame(tryFocus);
  };

  const restoreFocus = useCallback(() => {
    requestAnimationFrame(() => rowElement(latestIndex.current)?.focus({ preventScroll: true }));
  }, [rowElement, latestIndex]);

  return { focusableIndex, setActiveIndex, focusRow, restoreFocus };
}
