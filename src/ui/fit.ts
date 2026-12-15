// Keeping a popover inside the part of the page where it can be seen.

/** Gap kept between a popover and the edge of its visible area, in px. */
export const EDGE = 8;

export interface Span {
  readonly left: number;
  readonly right: number;
}

/**
 * How far to move a box sideways (negative = left) so it fits between min and max.
 * If it is wider than the space, its start edge wins: in left-to-right pages the left edge, so the text
 * that starts the line stays readable; in right-to-left pages the right edge.
 */
export function fitShift(left: number, right: number, min: number, max: number, rtl = false): number {
  const width = right - left;
  if (width > max - min) return rtl ? max - right : min - left;
  if (right > max) return max - right;
  if (left < min) return min - left;
  return 0;
}

/** The window, narrowed by every ancestor that cuts off overflowing content (a scrolling column). */
export function visibleArea(el: Element): Span {
  let left = 0;
  let right = window.innerWidth;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowX;
    if (o === 'visible') continue;
    const r = p.getBoundingClientRect();
    left = Math.max(left, r.left);
    right = Math.min(right, r.right);
  }
  return { left, right };
}
