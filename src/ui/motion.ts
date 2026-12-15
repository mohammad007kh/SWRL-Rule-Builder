// Small motion helpers. All animations respect "reduce motion" in the operating system.

import { useLayoutEffect, useRef } from 'preact/hooks';

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Same values as --ease-out, --ease-in, --dur-fast, --dur-med and --dur-slow in styles.css.
const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
const FAST = 140;
const MED = 200;
const SLOW = 280;

function canAnimate(el: Element | null): el is Element {
  return !!el && typeof el.animate === 'function';
}

/**
 * FLIP animation for a list: children with data-flip="key" slide from their old place to the new one
 * when the order changes, and new children fade and grow in.
 * Pass any value that changes when the list changes.
 */
export function useFlip<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null);
  const last = useRef<Map<string, DOMRect>>(new Map());
  const first = useRef(true);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-flip]'));
    const now = new Map(items.map((el) => [el.dataset.flip as string, el.getBoundingClientRect()]));
    if (!first.current && typeof Element.prototype.animate === 'function') {
      const reduce = reducedMotion();
      for (const el of items) {
        const key = el.dataset.flip as string;
        const before = last.current.get(key);
        const after = now.get(key);
        if (!after) continue;
        if (!before) {
          // Reduce motion: a short fade only, nothing grows or moves.
          const frames = reduce
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [{ opacity: 0, transform: 'scale(0.96) translateY(-4px)' }, { opacity: 1, transform: 'none' }];
          el.animate(frames, { duration: MED, easing: EASE_OUT });
          continue;
        }
        if (reduce) continue;
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: SLOW,
          easing: EASE_OUT,
        });
      }
    }
    first.current = false;
    last.current = now;
  }, [dep]);

  return ref;
}

/** Fade an element out, then run the action (used before deleting a card or a rule). */
const leaving = new WeakSet<Element>();

export function leaveThen(el: Element | null, action: () => void): void {
  if (!canAnimate(el)) {
    action();
    return;
  }
  // A second click while the element is already fading out is ignored, so the action runs once.
  if (leaving.has(el)) return;
  leaving.add(el);
  // Leaving is quicker than arriving. Reduce motion: fade only.
  const frames = reducedMotion()
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.94)' }];
  const anim = el.animate(frames, { duration: FAST, easing: EASE_IN, fill: 'forwards' });
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    try {
      action();
    } finally {
      leaving.delete(el);
      // If the action kept the element (nothing removed, or an error), show it again instead of leaving it invisible.
      if (el.isConnected) anim.cancel();
    }
  };
  anim.onfinish = run;
  anim.oncancel = run;
}
