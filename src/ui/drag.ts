// What is being dragged right now. Kept here because dataTransfer cannot be read during dragover.

import type { PaletteItem } from '../model/types';

export type DragPayload =
  | { readonly type: 'palette'; readonly item: PaletteItem }
  | { readonly type: 'atom'; readonly atomId: string };

let current: DragPayload | null = null;
let source: Element | null = null;

/** Visual state while dragging: zones show they take drops, the moved card fades to a ghost. */
function setDragLook(on: boolean): void {
  document.documentElement.classList.toggle('is-dragging', on);
  source?.classList.toggle('dragging', on);
}

export function startDrag(e: DragEvent, payload: DragPayload): void {
  current = payload;
  source = payload.type === 'atom' ? (e.currentTarget as Element | null) : null;
  // Next frame: the browser has already taken its picture of the dragged element, so the ghost look is not in it.
  requestAnimationFrame(() => {
    if (current === payload) setDragLook(true);
  });
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = payload.type === 'palette' ? 'copy' : 'move';
    // Some browsers need data to start a drag.
    e.dataTransfer.setData('text/plain', payload.type === 'palette' ? payload.item.predicate : payload.atomId);
  }
}

export function currentDrag(): DragPayload | null {
  return current;
}

export function endDrag(): void {
  setDragLook(false);
  current = null;
  source = null;
}

/** A stable colour for a variable name. The name is always shown too. */
export function varHue(name: string): number {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // Golden-angle steps spread neighbouring hashes far apart on the colour wheel.
  return Math.round((h * 137.508) % 360);
}
