// Small motion helpers. All animations respect "reduce motion" in the operating system.

import { useLayoutEffect, useRef } from 'preact/hooks';

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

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
    if (!first.current && !reducedMotion() && typeof Element.prototype.animate === 'function') {
      for (const el of items) {
        const key = el.dataset.flip as string;
        const before = last.current.get(key);
        const after = now.get(key);
        if (!after) continue;
        if (!before) {
          el.animate(
            [
              { opacity: 0, transform: 'scale(0.92) translateY(-6px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 260, easing: EASE },
          );
          continue;
        }
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: 300,
          easing: EASE,
        });
      }
    }
    first.current = false;
    last.current = now;
  }, [dep]);

  return ref;
}

/** Fade an element out, then run the action (used before deleting a card or a rule). */
export function leaveThen(el: Element | null, action: () => void): void {
  if (!el || reducedMotion() || typeof el.animate !== 'function') {
    action();
    return;
  }
  const anim = el.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'scale(0.9)' },
    ],
    { duration: 160, easing: 'ease-in', fill: 'forwards' },
  );
  anim.onfinish = action;
}
