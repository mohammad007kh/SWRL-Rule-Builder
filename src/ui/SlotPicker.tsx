import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findBuiltin } from '../model/builtins';
import type { Arg, Atom, Datatype, Vocabulary } from '../model/types';
import { DATATYPES } from '../model/types';
import { varHue } from './drag';
import { EDGE, fitShift, visibleArea } from './fit';
import { matches, NARROW } from './media';
import { code } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { Rich } from './Rich';

interface SlotPickerProps {
  atom: Atom;
  index: number;
  vocab: Vocabulary;
  variables: readonly string[];
  onPick: (arg: Arg) => void;
  onClose: () => void;
}

/** Does this slot take an individual (true) or a value (false)? */
export function slotTakesIndividual(atom: Atom, index: number): boolean {
  if (atom.kind === 'builtin') return false;
  if (atom.kind === 'data') return index === 0;
  return true;
}

/** The class an individual in this slot should belong to, when we know it. */
function expectedClass(atom: Atom, index: number, vocab: Vocabulary): string | undefined {
  if (atom.kind === 'class') return atom.predicate;
  if (atom.kind === 'object') {
    const p = vocab.objectProps.find((x) => x.name === atom.predicate);
    return index === 0 ? p?.domain : p?.range;
  }
  if (atom.kind === 'data' && index === 0) return vocab.dataProps.find((x) => x.name === atom.predicate)?.domain;
  return undefined;
}

function subclassesOf(vocab: Vocabulary, root: string): Set<string> {
  const out = new Set([root]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of vocab.classes) {
      if (!out.has(c.name) && c.parents.some((p) => out.has(p))) {
        out.add(c.name);
        grew = true;
      }
    }
  }
  return out;
}

function defaultDatatype(atom: Atom, vocab: Vocabulary): Datatype {
  if (atom.kind === 'data') {
    const r = vocab.dataProps.find((x) => x.name === atom.predicate)?.range;
    if (r && (DATATYPES as readonly string[]).includes(r)) return r as Datatype;
  }
  const g = atom.kind === 'builtin' ? findBuiltin(atom.predicate)?.group : undefined;
  if (g === 'String') return 'xsd:string';
  if (g === 'Date') return 'xsd:date';
  return atom.kind === 'builtin' ? 'xsd:int' : 'xsd:string';
}

const VAR_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function SlotPicker({ atom, index, vocab, variables, onPick, onClose }: SlotPickerProps) {
  const { t, dir } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const current = atom.args[index];
  const takesInd = slotTakesIndividual(atom, index);
  const cls = expectedClass(atom, index, vocab);
  const [showAll, setShowAll] = useState(!cls);
  const [newVar, setNewVar] = useState('');
  const [value, setValue] = useState(current?.kind === 'lit' ? current.value : '');
  const [datatype, setDatatype] = useState<Datatype>(current?.kind === 'lit' ? current.datatype : defaultDatatype(atom, vocab));

  const individuals = useMemo(() => {
    if (!takesInd) return [];
    if (showAll || !cls) return vocab.individuals.map((i) => i.name);
    const ok = subclassesOf(vocab, cls);
    return vocab.individuals.filter((i) => i.types.some((t) => ok.has(t))).map((i) => i.name);
  }, [takesInd, showAll, cls, vocab]);

  // Wider screens: a popover under the slot. It must stay inside the area that can show it: the window AND
  // every scrolling column around it (a column cuts off whatever sticks out). Slide it sideways to fit.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || matches(NARROW)) return;
    const area = visibleArea(el);
    const r = el.getBoundingClientRect();
    setShift(fitShift(r.left, r.right, area.left + EDGE, area.right - EDGE, dir === 'rtl'));
  }, []);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    // On phones the picker is a bottom sheet: focus the sheet, not a text field, so the keyboard does not pop up.
    if (matches(NARROW)) ref.current?.focus();
    else ref.current?.querySelector<HTMLElement>('button, input')?.focus();
    const onDoc = (e: PointerEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, []);

  const varName = newVar.replace(/^\?/, '').trim();
  const varOk = VAR_RE.test(varName);
  const valueOk = value.trim() !== '' || datatype === 'xsd:string';

  return (
    <>
    <div class="picker-backdrop" aria-hidden="true" />
    <div
      class="picker"
      ref={ref}
      style={shift ? { transform: `translateX(${shift}px)` } : undefined}
      tabIndex={-1}
      role="dialog"
      aria-label={t.picker.label(index + 1)}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <section>
        <h4>{t.picker.variable}</h4>
        <div class="chips">
          {variables.map((v) => (
            <button key={v} type="button" class="chip var" dir="ltr" style={{ '--h': varHue(v) }} onClick={() => onPick({ kind: 'var', name: v })}>
              ?{v}
            </button>
          ))}
        </div>
        <form
          class="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (varOk) onPick({ kind: 'var', name: varName });
          }}
        >
           <input dir="ltr" aria-label={t.picker.newVarLabel} placeholder={t.picker.newVarPlaceholder} value={newVar} onInput={(e) => setNewVar((e.target as HTMLInputElement).value)} />
          <button type="submit" disabled={!varOk}><Rich text={t.picker.useVar(code(`?${varName || '…'}`))} /></button>
        </form>
      </section>

      {takesInd ? (
        <section>
          <h4>
            <span>{t.picker.individual}{cls && !showAll ? <> (<bdi dir="ltr">{cls}</bdi>)</> : ''}</span>
            {cls && (
              <label class="small">
                <input type="checkbox" checked={showAll} onChange={() => setShowAll(!showAll)} /> {t.picker.showAll}
              </label>
            )}
          </h4>
          <div class="chips scroll">
            {individuals.length === 0 && <span class="muted">{t.picker.noIndividuals}</span>}
            {individuals.map((n) => (
              <button key={n} type="button" class="chip ind" dir="ltr" onClick={() => onPick({ kind: 'ind', name: n })}>
                {n}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section>
          <h4>{t.picker.value}</h4>
          <form
            class="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (valueOk) onPick({ kind: 'lit', value: value.trim(), datatype });
            }}
          >
             <input dir="ltr" aria-label={t.picker.valueLabel} placeholder={datatype === 'xsd:date' ? '2026-12-31' : t.picker.valuePlaceholder} value={value} onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
            <select dir="ltr" aria-label={t.picker.datatype} value={datatype} onChange={(e) => setDatatype((e.target as HTMLSelectElement).value as Datatype)}>
              {DATATYPES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <button type="submit" disabled={!valueOk}>{t.picker.use}</button>
          </form>
        </section>
      )}

      <div class="row end">
        <button type="button" class="link" onClick={() => onPick({ kind: 'empty' })}>{t.picker.clear}</button>
        <button type="button" onClick={onClose}>{t.picker.close}</button>
      </div>
    </div>
    </>
  );
}
