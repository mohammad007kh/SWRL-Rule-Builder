import { findBuiltin, roleOf } from '../model/builtins';
import { argText, predicateText } from '../model/swrlText';
import type { Arg, Atom, Vocabulary, Zone } from '../model/types';
import type { Message } from '../model/validate';
import { endDrag, startDrag, varHue } from './drag';
import { atomNumber } from '../model/ruleGraph';
import { leaveThen } from './motion';
import { COARSE, useMedia } from './media';
import { Menu } from './Menu';
import { SlotPicker } from './SlotPicker';
import { code, plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { type Catalog, type I18n, messageText } from '../i18n/i18n';
import { Rich } from './Rich';

export interface CardActions {
  onArg: (atomId: string, index: number, arg: Arg) => void;
  onShift: (atomId: string, delta: -1 | 1) => void;
  onSwapZone: (atomId: string) => void;
  onDuplicate: (atomId: string) => void;
  onDelete: (atomId: string) => void;
  onAddSlot: (atomId: string) => void;
  onRemoveSlot: (atomId: string) => void;
  onOpenSlot: (key: string | null) => void;
  onHover: (atomId: string | null) => void;
}

interface AtomCardProps {
  atom: Atom;
  zone: Zone;
  position: number;
  total: number;
  vocab: Vocabulary;
  variables: readonly string[];
  messages: readonly Message[];
  openSlot: string | null;
  highlighted: boolean;
  /** Phones: the card tools go into one "⋯" menu. */
  compact: boolean;
  actions: CardActions;
}

/** Fades the card out, deletes it, then focuses the next card in the zone (or the zone title). */
function deleteCard(card: Element | null, run: () => void): void {
  const zone = card?.closest('.zone');
  const cards = zone ? Array.from(zone.querySelectorAll<HTMLElement>('li.card')) : [];
  const at = card ? cards.indexOf(card as HTMLElement) : -1;
  leaveThen(card, () => {
    run();
    requestAnimationFrame(() => {
      const left = zone ? Array.from(zone.querySelectorAll<HTMLElement>('li.card')) : [];
      const next = left[Math.min(at, left.length - 1)] ?? zone?.querySelector<HTMLElement>('.zone-title');
      next?.focus();
    });
  });
}

type RoleName = Exclude<keyof Catalog['card']['roles'], 'valueN'>;

/** The name of a slot in the reader's language. Single letters (x, y, s1) stay as they are. */
function slotRole(t: Catalog, atom: Atom, i: number): string {
  const roles = t.card.roles;
  const name = (r: string): string => (r in roles && r !== 'valueN' ? roles[r as RoleName] : r);
  if (atom.kind === 'builtin') {
    const def = findBuiltin(atom.predicate);
    return def ? name(roleOf(def, i)) : roles.valueN(i + 1);
  }
  if (atom.kind === 'class') return roles.individual;
  if (atom.kind === 'data') return i === 0 ? roles.subject : roles.value;
  return i === 0 ? roles.subject : roles.object;
}

/** What a built-in does and an example, for tooltips. */
export function builtinTip(i: I18n, name: string): string | undefined {
  const def = findBuiltin(name);
  if (!def) return undefined;
  const h = i.t.builtinHelp;
  const help = def.group === 'Comparison' ? h.compare(code(SYMBOLS[name] ?? name)) : (h as unknown as Record<string, string>)[name] ?? '';
  return plain(`${help} ${i.t.palette.example(code(def.example))}`);
}

const SYMBOLS: Readonly<Record<string, string>> = {
  equal: '=', notEqual: '≠', lessThan: '<', lessThanOrEqual: '≤', greaterThan: '>', greaterThanOrEqual: '≥',
};

export function AtomCard({ atom, zone, position, total, vocab, variables, messages, openSlot, highlighted, compact, actions }: AtomCardProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const coarse = useMedia(COARSE);
  const def = atom.kind === 'builtin' ? findBuiltin(atom.predicate) : undefined;
  const severity = messages.some((m) => m.severity === 'error') ? 'error' : messages.some((m) => m.severity === 'warning') ? 'warning' : '';
  const canAdd = def ? atom.args.length < def.maxArgs : false;
  const canRemove = def ? atom.args.length > def.minArgs : false;
  const other = zone === 'body' ? t.zone.then : t.zone.if;
  const kindLabel = t.card.kinds[atom.kind];
  const pred = predicateText(atom);

  const onKey = (e: KeyboardEvent): void => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteCard(e.currentTarget as Element, () => actions.onDelete(atom.id));
    } else if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      actions.onShift(atom.id, -1);
    } else if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      actions.onShift(atom.id, 1);
    }
  };

  return (
    <li
      class={`card kind-${atom.kind} ${severity} ${highlighted ? 'hl' : ''} ${compact ? 'compact' : ''}`}
      data-flip={atom.id}
      tabIndex={0}
      onMouseEnter={() => actions.onHover(atom.id)}
      onMouseLeave={() => actions.onHover(null)}
      draggable={!coarse}
      data-atom-id={atom.id}
      aria-label={plain(t.card.label(kindLabel, position + 1, total, code(`${pred}(${atom.args.map(argText).join(', ')})`)))}
      onDragStart={(e) => startDrag(e, { type: 'atom', atomId: atom.id })}
      onDragEnd={endDrag}
      onKeyDown={onKey}
    >
      <div class="card-main">
        <span class={`num ${zone}`} title={plain(t.card.numberTitle)}>{atomNumber(zone, position)}</span>
        <span class="grip" aria-hidden="true" title={t.card.dragTitle}>⋮⋮</span>
        <span class="pred" title={def ? builtinTip(i18n, atom.predicate) : kindLabel}>{pred}</span>
        <span class="paren">(</span>
        {atom.args.map((arg, i) => {
          const key = `${atom.id}:${i}`;
          const style = arg.kind === 'var' ? { '--h': varHue(arg.name) } : undefined;
          return (
            <span key={i} class="slot-wrap">
              {i > 0 && <span class="comma">,</span>}
              <button
                type="button"
                class={`slot ${arg.kind}`}
                style={style}
                title={slotRole(t, atom, i)}
                aria-label={plain(t.card.slotLabel(slotRole(t, atom, i), arg.kind === 'empty' ? t.card.slotEmpty : code(argText(arg))))}
                aria-expanded={openSlot === key}
                onClick={() => actions.onOpenSlot(openSlot === key ? null : key)}
              >
                {arg.kind === 'empty' ? <span class="role" dir="auto">{slotRole(t, atom, i)}</span> : argText(arg)}
              </button>
              {openSlot === key && (
                <SlotPicker
                  atom={atom}
                  index={i}
                  vocab={vocab}
                  variables={variables}
                  onPick={(a) => {
                    actions.onArg(atom.id, i, a);
                    actions.onOpenSlot(null);
                  }}
                  onClose={() => actions.onOpenSlot(null)}
                />
              )}
            </span>
          );
        })}
        <span class="paren">)</span>
        {canAdd && (
          <button type="button" class="mini" title={t.card.addSlot} aria-label={t.card.addSlotLabel} onClick={() => actions.onAddSlot(atom.id)}>+</button>
        )}
        {canRemove && (
          <button type="button" class="mini" title={t.card.removeSlot} aria-label={t.card.removeSlotLabel} onClick={() => actions.onRemoveSlot(atom.id)}>−</button>
        )}
      </div>
      {compact ? (
        <Menu
          class="card-menu"
          label={t.card.menu(code(pred))}
          items={[
            { id: 'up', icon: '↑', label: t.card.up, disabled: position === 0, onSelect: () => actions.onShift(atom.id, -1) },
            { id: 'down', icon: '↓', label: t.card.down, disabled: position === total - 1, onSelect: () => actions.onShift(atom.id, 1) },
            { id: 'swap', icon: '⇄', label: t.card.moveTo(other), onSelect: () => actions.onSwapZone(atom.id) },
            { id: 'dup', icon: '⧉', label: t.card.duplicate, onSelect: () => actions.onDuplicate(atom.id) },
            {
              id: 'delete',
              icon: '✕', label: t.card.delete,
              danger: true,
              onSelect: () => deleteCard(document.querySelector(`li.card[data-atom-id="${atom.id}"]`), () => actions.onDelete(atom.id)),
            },
          ]}
        />
      ) : (
        <div class="card-tools">
          <button type="button" class="mini" disabled={position === 0} title={plain(t.card.upTitle)} aria-label={t.card.up} onClick={() => actions.onShift(atom.id, -1)}>↑</button>
          <button type="button" class="mini" disabled={position === total - 1} title={plain(t.card.downTitle)} aria-label={t.card.down} onClick={() => actions.onShift(atom.id, 1)}>↓</button>
          <button type="button" class="mini" title={t.card.moveTo(other)} aria-label={t.card.moveTo(other)} onClick={() => actions.onSwapZone(atom.id)}>⇄ {other}</button>
          <button type="button" class="mini" title={t.card.duplicate} aria-label={t.card.duplicate} onClick={() => actions.onDuplicate(atom.id)}>⧉</button>
          <button type="button" class="mini danger" title={t.card.deleteTitle} aria-label={t.card.delete} onClick={(e) => deleteCard((e.currentTarget as Element).closest('li.card'), () => actions.onDelete(atom.id))}>✕</button>
        </div>
      )}
      {messages.length > 0 && (
        <ul class="card-msgs">
          {messages.map((m, i) => (
            <li key={i} class={m.severity}><Rich text={messageText(i18n, m).text} /></li>
          ))}
        </ul>
      )}
    </li>
  );
}
