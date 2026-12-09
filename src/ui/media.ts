// Media queries the layout depends on. Keep these in step with the breakpoints in styles.css.

import { useEffect, useState } from 'preact/hooks';

/** Three columns side by side (1024-1100: the palette starts as a rail). */
export const WIDE = '(min-width: 1024px)';
/** Tablet landscape: the palette is a collapsible rail by default. */
export const MID = '(min-width: 1024px) and (max-width: 1100px)';
/** Phones: one column, bottom tab bar, compact header, menus instead of button rows. */
export const NARROW = '(max-width: 760px)';
/** Touch screens: no HTML5 dragging, bigger targets. */
export const COARSE = '(pointer: coarse)';

export function matches(query: string): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
}

/** True while the media query matches; follows changes (rotation, window resize). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matches(query));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(query);
    const update = (): void => setOn(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return on;
}
