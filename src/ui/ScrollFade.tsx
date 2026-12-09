import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

interface ScrollFadeProps {
  /** Classes of the scrolling element. */
  class: string;
  children: ComponentChildren;
  role?: 'tablist';
}

/**
 * A horizontal scroller with a soft fade on the side(s) that have more content,
 * so it is clear that it scrolls. Works in left-to-right and right-to-left pages.
 */
export function ScrollFade({ class: cls, children, role }: ScrollFadeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (): void => {
      // scrollLeft is negative in right-to-left pages; the distance from the start is its absolute value.
      const from = Math.abs(el.scrollLeft);
      const next = { start: from > 2, end: from + el.clientWidth < el.scrollWidth - 2 };
      setMore((m) => (m.start === next.start && m.end === next.end ? m : next));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
    };
  });

  return (
    <div class={`fade-box ${more.start ? 'more-start' : ''} ${more.end ? 'more-end' : ''}`}>
      <div ref={ref} class={cls} role={role}>
        {children}
      </div>
    </div>
  );
}
