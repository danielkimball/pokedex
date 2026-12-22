/** The part of the device that scrolls: its position per path, and long lists inside it. */

import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType, useOutletContext } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';

/** Where each path was scrolled to. Outlives the shell, which the card viewer replaces. */
const positions = new Map<string, number>();

/** Going back, or tapping a key, returns to where you were; opening something new starts at the top. */
export function useScrollMemory(element: HTMLElement | null): void {
  const { pathname, state } = useLocation();
  const type = useNavigationType();
  const keep = type === 'POP' || (state as { tab?: boolean } | null)?.tab;
  useLayoutEffect(() => {
    if (!element) return;
    element.scrollTop = keep ? positions.get(pathname) ?? 0 : 0;
    const save = () => positions.set(pathname, element.scrollTop);
    element.addEventListener('scroll', save, { passive: true });
    return () => element.removeEventListener('scroll', save);
    // Only a new path moves the screen; `keep` belongs to that same navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [element, pathname]);
}

export const useScreenElement = () => useOutletContext<HTMLElement | null>();

/** Long lists: only the rows near the screen exist. Attach `ref` to the element that holds them. */
export function useRows(count: number, rowHeight: number, overscan = 8) {
  const screen = useScreenElement();
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    if (ref.current && screen) {
      setTop(ref.current.getBoundingClientRect().top - screen.getBoundingClientRect().top + screen.scrollTop);
    }
  }, [screen, count]);
  // eslint-disable-next-line react-hooks/incompatible-library
  const rows = useVirtualizer({
    count,
    getScrollElement: () => screen,
    estimateSize: () => rowHeight,
    overscan,
    scrollMargin: top,
  });
  return {
    ref,
    height: count * rowHeight,
    rows: rows.getVirtualItems().map(row => ({ index: row.index, y: row.start - top })),
    scrollToRow: (index: number, offset = 0) => screen?.scrollTo({ top: top + index * rowHeight - offset }),
  };
}
