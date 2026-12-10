import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { plain } from '../i18n/code';
import { Rich } from './Rich';

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** A symbol shown before the label, hidden from screen readers. */
  readonly icon?: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  /** Shown apart from the other items, in red (for delete). */
  readonly danger?: boolean;
  /** A choice among several (language): shown with ✓ when checked (role menuitemradio). */
  readonly checked?: boolean;
  /** Language of the label, when it is not the page language. */
  readonly lang?: string;
  /** Starts a group: a separator and this heading come before the item. */
  readonly group?: string;
}

interface MenuProps {
  /** Accessible name of the button, e.g. "Actions for hasAge". */
  label: string;
  items: readonly MenuItem[];
  class?: string;
  icon?: string;
}

/** Space kept free at the bottom of the screen (the tab bar on phones). */
const BOTTOM_GAP = 72;

/**
 * A "⋯" button that opens a menu (WAI-ARIA menu button pattern).
 * Arrow keys move, Home/End jump, Escape closes and returns focus to the button.
 */
export function Menu({ label, items, class: cls = '', icon = '⋯' }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const enabled = (): HTMLButtonElement[] => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? []);
  const close = (refocus: boolean): void => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !menu.current) return;
    const r = menu.current.getBoundingClientRect();
    setUp(r.bottom > window.innerHeight - BOTTOM_GAP && r.top - r.height > 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    enabled()[0]?.focus();
    const onDoc = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) close(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open]);

  const onKey = (e: KeyboardEvent): void => {
    const list = enabled();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number): void => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') close(false);
  };

  const firstDanger = items.findIndex((i) => i.danger);
  return (
    <div class={`menu-wrap ${cls}`}>
      <button
        ref={btn}
        type="button"
        class="menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={plain(label)}
        title={plain(label)}
        onClick={() => (open ? close(true) : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span aria-hidden="true">{icon}</span>
      </button>
      {open && (
        <div ref={menu} class={`menu ${up ? 'up' : ''}`} role="menu" aria-label={plain(label)} onKeyDown={onKey}>
          {items.map((it, i) => [
            (i === firstDanger || it.group) && i > 0 ? <div key={`sep${i}`} role="separator" class="menu-sep" /> : null,
            it.group ? <div key={`group${i}`} class="menu-group" aria-hidden="true">{it.group}</div> : null,
            <button
              key={it.id}
              type="button"
              role={it.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={it.checked}
              lang={it.lang}
              tabIndex={-1}
              class={it.danger ? 'danger' : ''}
              disabled={it.disabled}
              onClick={() => {
                close(true);
                it.onSelect();
              }}
            >
              {it.icon && <span class="menu-icon" aria-hidden="true">{it.icon}</span>}
              {it.checked !== undefined && <span class="menu-icon" aria-hidden="true">{it.checked ? '✓' : ''}</span>}
              <span><Rich text={it.label} /></span>
            </button>,
          ])}
        </div>
      )}
    </div>
  );
}
