import { useRef } from 'react';

/** Longer than the gap in a double-click, shorter than a deliberate next click. */
const DOUBLE_CLICK_MS = 350;

/**
 * Some clicks move another button under the pointer. This ignores the second
 * half of a double-click, so it cannot press that button by accident.
 */
export function useSettled() {
  const movedAt = useRef(-Infinity);
  return {
    moved: () => { movedAt.current = performance.now(); },
    settled: () => performance.now() - movedAt.current >= DOUBLE_CLICK_MS,
  };
}
