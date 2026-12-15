import { useEffect, useState } from 'preact/hooks';
import {
  addArg, duplicateAtom, findAtom, moveAtom, removeAtom, removeLastArg, setArg, shiftAtom, variablesOf,
} from '../model/ruleOps';
import type { Rule, Vocabulary, Zone } from '../model/types';
import { firstError, hasErrors, type Message } from '../model/validate';
import { AtomCard, type CardActions } from './AtomCard';
import { currentDrag, endDrag } from './drag';
import { useFlip } from './motion';
import type { Action } from '../state/store';
import { plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { messageText } from '../i18n/i18n';
import { Rich } from './Rich';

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
  const i18n = useI18n();
  const { t } = i18n;
  const zonesRef = useFlip<HTMLDivElement>(rule);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ zone: Zone; index: number } | null>(null);
  // A drag cancelled with Esc or dropped elsewhere fires no dragleave here: clear the target when any drag ends.
  useEffect(() => {
    const clear = (): void => setDropAt(null);
    document.addEventListener('dragend', clear);
    return () => document.removeEventListener('dragend', clear);
  }, []);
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
        class={`zone ${zone} ${active ? 'active' : ''} ${dropAt?.zone === zone ? 'over' : ''}`}
        aria-label={t.zone.label(title, active)}
        onClick={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('zone-head')) dispatch({ type: 'setZone', zone });
        }}
      >
        <header class="zone-head">
          <button type="button" class="zone-title" aria-pressed={active} onClick={() => dispatch({ type: 'setZone', zone })} title={plain(t.zone.titleHint)}>
            {title}
          </button>
          {zone === 'body' ? (
            <span class="all-at-once" title={plain(t.zone.allAtOnceTitle)}>
              {t.zone.allAtOnce}
            </span>
          ) : (
            <span class="muted"><Rich text={help} /></span>
          )}
          {onAddFromPalette && (
            <button type="button" class="zone-add" aria-label={t.zone.addLabel(zone === 'body' ? t.zone.if : t.zone.then)} onClick={() => onAddFromPalette(zone)}>
              {t.zone.add}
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
            i < list.length - 1 ? <li key={`and${i}`} class="and" aria-hidden="true">{t.zone.and}</li> : null,
          ])}
          {dropAt?.zone === zone && dropAt.index === list.length && <li class="drop-mark" aria-hidden="true" />}
          {list.length === 0 && (
            <li class="empty-zone"><Rich text={onAddFromPalette ? t.zone.empty : active ? t.zone.dropHereActive : t.zone.dropHere} /></li>
          )}
        </ol>
      </section>
    );
  };

  const valid = !hasErrors(messages);
  const error = firstError(messages);
  return (
    <div class="editor">
      <div class="meta">
        <label>
          {t.editor.name}
          <input
            dir="ltr"
            value={rule.name}
            required
            aria-required="true"
            onInput={(e) => update({ ...rule, name: (e.target as HTMLInputElement).value })}
          />
        </label>
        <label class="grow">
          {t.editor.comment}
          <input dir="auto" value={rule.comment} placeholder={t.editor.commentPlaceholder} onInput={(e) => update({ ...rule, comment: (e.target as HTMLInputElement).value })} />
        </label>
        <label class="check">
          <input type="checkbox" checked={rule.enabled} onChange={() => update({ ...rule, enabled: !rule.enabled })} /> {t.editor.enabled}
        </label>
      </div>
      <div class="zones" ref={zonesRef}>
        {zoneView('body', t.zone.ifTitle, '')}
        <div class="arrow" aria-hidden="true">
          <span class="arrow-side">{i18n.dir === 'rtl' ? '←' : '→'}</span>
          <span class="arrow-down">↓</span>
        </div>
        {zoneView('head', t.zone.thenTitle, t.zone.thenHelp)}
      </div>
      <p class={`status ${valid ? 'ok' : 'bad'}`} role="status" aria-live="polite">
        {valid ? '✓ ' : '✕ '}
        <Rich text={error ? messageText(i18n, error).text : t.editor.valid} />
      </p>
    </div>
  );
}
