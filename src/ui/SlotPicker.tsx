import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findBuiltin } from '../model/builtins';
import type { Arg, Atom, Datatype, Vocabulary } from '../model/types';
import { DATATYPES } from '../model/types';
import { varHue } from './drag';
import { matches, NARROW } from './media';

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

  // Wider screens: a popover under the slot. If it would leave the screen, align it to the other edge.
  const [flip, setFlip] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || matches(NARROW)) return;
    const r = el.getBoundingClientRect();
    setFlip(r.right > window.innerWidth - 4 || r.left < 4);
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
      class={`picker ${flip ? 'flip' : ''}`}
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-label={`Choose value ${index + 1}`}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <section>
        <h4>Variable</h4>
        <div class="chips">
          {variables.map((v) => (
            <button key={v} type="button" class="chip var" style={{ '--h': varHue(v) }} onClick={() => onPick({ kind: 'var', name: v })}>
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
          <input aria-label="New variable name" placeholder="new, e.g. b" value={newVar} onInput={(e) => setNewVar((e.target as HTMLInputElement).value)} />
          <button type="submit" disabled={!varOk}>Use ?{varName || '…'}</button>
        </form>
      </section>

      {takesInd ? (
        <section>
          <h4>
            Individual{cls && !showAll ? ` (${cls})` : ''}
            {cls && (
              <label class="small">
                <input type="checkbox" checked={showAll} onChange={() => setShowAll(!showAll)} /> show all
              </label>
            )}
          </h4>
          <div class="chips scroll">
            {individuals.length === 0 && <span class="muted">No individuals of this class.</span>}
            {individuals.map((n) => (
              <button key={n} type="button" class="chip ind" onClick={() => onPick({ kind: 'ind', name: n })}>
                {n}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section>
          <h4>Value (typed literal)</h4>
          <form
            class="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (valueOk) onPick({ kind: 'lit', value: value.trim(), datatype });
            }}
          >
            <input aria-label="Value" placeholder={datatype === 'xsd:date' ? '2026-12-31' : 'e.g. 18'} value={value} onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
            <select aria-label="Datatype" value={datatype} onChange={(e) => setDatatype((e.target as HTMLSelectElement).value as Datatype)}>
              {DATATYPES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <button type="submit" disabled={!valueOk}>Use</button>
          </form>
        </section>
      )}

      <div class="row end">
        <button type="button" class="link" onClick={() => onPick({ kind: 'empty' })}>Clear slot</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
    </>
  );
}
