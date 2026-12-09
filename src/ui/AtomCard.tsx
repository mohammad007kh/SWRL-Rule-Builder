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
import { T } from './text';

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

const KIND_LABEL: Record<Atom['kind'], string> = {
  class: 'Class atom',
  object: 'Object property atom (OTP)',
  data: 'Data property atom (DTP)',
  builtin: 'Built-in atom',
  same: 'sameAs atom',
  different: 'differentFrom atom',
};

function slotRole(atom: Atom, i: number): string {
  if (atom.kind === 'builtin') {
    const def = findBuiltin(atom.predicate);
    return def ? roleOf(def, i) : `value ${i + 1}`;
  }
  if (atom.kind === 'class') return 'individual';
  if (atom.kind === 'data') return i === 0 ? 'subject' : 'value';
  return i === 0 ? 'subject' : 'object';
}

export function AtomCard({ atom, zone, position, total, vocab, variables, messages, openSlot, highlighted, compact, actions }: AtomCardProps) {
  const coarse = useMedia(COARSE);
  const def = atom.kind === 'builtin' ? findBuiltin(atom.predicate) : undefined;
  const severity = messages.some((m) => m.severity === 'error') ? 'error' : messages.some((m) => m.severity === 'warning') ? 'warning' : '';
  const canAdd = def ? atom.args.length < def.maxArgs : false;
  const canRemove = def ? atom.args.length > def.minArgs : false;
  const other = zone === 'body' ? 'THEN' : 'IF';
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
      aria-label={`${KIND_LABEL[atom.kind]} ${position + 1} of ${total}: ${pred}(${atom.args.map(argText).join(', ')})`}
      onDragStart={(e) => startDrag(e, { type: 'atom', atomId: atom.id })}
      onDragEnd={endDrag}
      onKeyDown={onKey}
    >
      <div class="card-main">
        <span class={`num ${zone}`} title="Card number. It matches the diagram and the sentence. It is a label, not a step.">{atomNumber(zone, position)}</span>
        <span class="grip" aria-hidden="true" title="Drag to move">⋮⋮</span>
        <span class="pred" title={def ? `${def.help} Example: ${def.example}` : KIND_LABEL[atom.kind]}>{pred}</span>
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
                title={slotRole(atom, i)}
                aria-label={`${slotRole(atom, i)}: ${arg.kind === 'empty' ? 'empty, choose a value' : argText(arg)}`}
                aria-expanded={openSlot === key}
                onClick={() => actions.onOpenSlot(openSlot === key ? null : key)}
              >
                {arg.kind === 'empty' ? <span class="role">{slotRole(atom, i)}</span> : argText(arg)}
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
          <button type="button" class="mini" title="Add a value" aria-label="Add a value slot" onClick={() => actions.onAddSlot(atom.id)}>+</button>
        )}
        {canRemove && (
          <button type="button" class="mini" title="Remove the last value" aria-label="Remove the last value slot" onClick={() => actions.onRemoveSlot(atom.id)}>−</button>
        )}
      </div>
      {compact ? (
        <Menu
          class="card-menu"
          label={T.card.menu(pred)}
          items={[
            { id: 'up', icon: '↑', label: T.card.up, disabled: position === 0, onSelect: () => actions.onShift(atom.id, -1) },
            { id: 'down', icon: '↓', label: T.card.down, disabled: position === total - 1, onSelect: () => actions.onShift(atom.id, 1) },
            { id: 'swap', icon: '⇄', label: T.card.moveTo(zone === 'body' ? 'head' : 'body'), onSelect: () => actions.onSwapZone(atom.id) },
            { id: 'dup', icon: '⧉', label: T.card.duplicate, onSelect: () => actions.onDuplicate(atom.id) },
            {
              id: 'delete',
              icon: '✕', label: T.card.delete,
              danger: true,
              onSelect: () => deleteCard(document.querySelector(`li.card[data-atom-id="${atom.id}"]`), () => actions.onDelete(atom.id)),
            },
          ]}
        />
      ) : (
        <div class="card-tools">
          <button type="button" class="mini" disabled={position === 0} title="Move up (Alt+↑). This only changes how the rule is written, not what it means." aria-label="Move up" onClick={() => actions.onShift(atom.id, -1)}>↑</button>
          <button type="button" class="mini" disabled={position === total - 1} title="Move down (Alt+↓). This only changes how the rule is written, not what it means." aria-label="Move down" onClick={() => actions.onShift(atom.id, 1)}>↓</button>
          <button type="button" class="mini" title={`Move to ${other}`} aria-label={`Move to ${other}`} onClick={() => actions.onSwapZone(atom.id)}>⇄ {other}</button>
          <button type="button" class="mini" title="Duplicate" aria-label="Duplicate" onClick={() => actions.onDuplicate(atom.id)}>⧉</button>
          <button type="button" class="mini danger" title="Delete (Delete key)" aria-label="Delete" onClick={(e) => deleteCard((e.currentTarget as Element).closest('li.card'), () => actions.onDelete(atom.id))}>✕</button>
        </div>
      )}
      {messages.length > 0 && (
        <ul class="card-msgs">
          {messages.map((m, i) => (
            <li key={i} class={m.severity}>{m.text}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
