import { useState } from 'preact/hooks';
import {
  addArg, duplicateAtom, findAtom, moveAtom, removeAtom, removeLastArg, setArg, shiftAtom, variablesOf,
} from '../model/ruleOps';
import type { Rule, Vocabulary, Zone } from '../model/types';
import { hasErrors, type Message, statusLine } from '../model/validate';
import { AtomCard, type CardActions } from './AtomCard';
import { currentDrag, endDrag } from './drag';
import { useFlip } from './motion';
import type { Action } from '../state/store';
import { T } from './text';

interface RuleEditorProps {
  rule: Rule;
  vocab: Vocabulary;
  messages: readonly Message[];
  activeZone: Zone;
  hoverAtom: string | null;
  onHover: (atomId: string | null) => void;
  /** Phones: card tools in a menu. */
  compact: boolean;
  /** Phones: "+ Add" in a zone opens the palette for that zone. */
  onAddFromPalette?: (zone: Zone) => void;
  dispatch: (a: Action) => void;
}

/** Index where a drop at clientY lands, from the cards in the list. */
function dropIndex(list: HTMLElement, clientY: number): number {
  const cards = Array.from(list.querySelectorAll<HTMLElement>(':scope > li.card'));
  const i = cards.findIndex((c) => {
    const r = c.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });
  return i < 0 ? cards.length : i;
}

export function RuleEditor({ rule, vocab, messages, activeZone, hoverAtom, onHover, compact, onAddFromPalette, dispatch }: RuleEditorProps) {
  const zonesRef = useFlip<HTMLDivElement>(rule);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ zone: Zone; index: number } | null>(null);
  const update = (r: Rule): void => dispatch({ type: 'updateRule', rule: r });
  const variables = variablesOf(rule);

  const actions: CardActions = {
    onArg: (id, i, arg) => update(setArg(rule, id, i, arg)),
    onShift: (id, d) => update(shiftAtom(rule, id, d)),
    onSwapZone: (id) => {
      const f = findAtom(rule, id);
      if (!f) return;
      const to: Zone = f.zone === 'body' ? 'head' : 'body';
      update(moveAtom(rule, id, to, rule[to].length));
    },
    onDuplicate: (id) => update(duplicateAtom(rule, id)),
    onDelete: (id) => update(removeAtom(rule, id)),
    onAddSlot: (id) => update(addArg(rule, id)),
    onRemoveSlot: (id) => update(removeLastArg(rule, id)),
    onOpenSlot: setOpenSlot,
    onHover,
  };

  const onDrop = (zone: Zone, e: DragEvent): void => {
    e.preventDefault();
    const payload = currentDrag();
    const index = dropIndex(e.currentTarget as HTMLElement, e.clientY);
    setDropAt(null);
    endDrag();
    if (!payload) return;
    if (payload.type === 'palette') dispatch({ type: 'addItem', item: payload.item, zone, index });
    else update(moveAtom(rule, payload.atomId, zone, index));
  };

  const zoneView = (zone: Zone, title: string, help: string) => {
    const list = rule[zone];
    const active = activeZone === zone;
    return (
      <section
        class={`zone ${zone} ${active ? 'active' : ''}`}
        aria-label={`${title} zone${active ? ', selected' : ''}`}
        onClick={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('zone-head')) dispatch({ type: 'setZone', zone });
        }}
      >
        <header class="zone-head">
          <button type="button" class="zone-title" aria-pressed={active} onClick={() => dispatch({ type: 'setZone', zone })} title="Palette clicks add here">
            {title}
          </button>
          {zone === 'body' ? (
            <span
              class="all-at-once"
              title="SWRL checks all IF conditions together. The numbers and the ↑ ↓ buttons only change how the rule is written, never what it means."
            >
              ✓ all checked at once · order does not matter
            </span>
          ) : (
            <span class="muted">{help}</span>
          )}
          {onAddFromPalette && (
            <button type="button" class="zone-add" aria-label={T.zone.addLabel(zone)} onClick={() => onAddFromPalette(zone)}>
              {T.zone.add}
            </button>
          )}
        </header>
        <ol
          class="cards"
          onDragOver={(e) => {
            if (!currentDrag()) return;
            e.preventDefault();
            const index = dropIndex(e.currentTarget as HTMLElement, e.clientY);
            if (dropAt?.zone !== zone || dropAt.index !== index) setDropAt({ zone, index });
          }}
          onDragLeave={(e) => {
            if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropAt(null);
          }}
          onDrop={(e) => onDrop(zone, e)}
        >
          {list.map((atom, i) => [
            dropAt?.zone === zone && dropAt.index === i ? <li key={`drop${i}`} class="drop-mark" aria-hidden="true" /> : null,
            <AtomCard
              key={atom.id}
              atom={atom}
              zone={zone}
              position={i}
              total={list.length}
              vocab={vocab}
              variables={variables}
              messages={messages.filter((m) => m.atomId === atom.id)}
              openSlot={openSlot}
              highlighted={hoverAtom === atom.id}
              compact={compact}
              actions={actions}
            />,
            i < list.length - 1 ? <li key={`and${i}`} class="and" aria-hidden="true">AND</li> : null,
          ])}
          {dropAt?.zone === zone && dropAt.index === list.length && <li class="drop-mark" aria-hidden="true" />}
          {list.length === 0 && (
            <li class="empty-zone">{onAddFromPalette ? T.zone.empty : `Drop atoms here${active ? ', or click items in the palette' : ''}.`}</li>
          )}
        </ol>
      </section>
    );
  };

  const valid = !hasErrors(messages);
  return (
    <div class="editor">
      <div class="meta">
        <label>
          Name
          <input
            value={rule.name}
            required
            aria-required="true"
            onInput={(e) => update({ ...rule, name: (e.target as HTMLInputElement).value })}
          />
        </label>
        <label class="grow">
          Comment
          <input value={rule.comment} placeholder="What does the rule say, in one sentence?" onInput={(e) => update({ ...rule, comment: (e.target as HTMLInputElement).value })} />
        </label>
        <label class="check">
          <input type="checkbox" checked={rule.enabled} onChange={() => update({ ...rule, enabled: !rule.enabled })} /> Enabled
        </label>
      </div>
      <div class="zones" ref={zonesRef}>
        {zoneView('body', 'IF (body)', 'all must be true · their order does not matter')}
        <div class="arrow" aria-hidden="true">→</div>
        {zoneView('head', 'THEN (head)', 'what the rule adds')}
      </div>
      <p class={`status ${valid ? 'ok' : 'bad'}`} role="status" aria-live="polite">
        {valid ? '✓ ' : '✕ '}
        {statusLine(messages)}
      </p>
    </div>
  );
}
