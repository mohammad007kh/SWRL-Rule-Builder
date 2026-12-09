import { useMemo, useState } from 'preact/hooks';
import { BUILTINS, type BuiltinGroup } from '../model/builtins';
import type { AtomKind, PaletteItem, Vocabulary, Zone } from '../model/types';
import { endDrag, startDrag } from './drag';
import { COARSE, useMedia } from './media';
import { T } from './text';

interface PaletteProps {
  vocab: Vocabulary;
  /** label: the name shown in the palette, for the "Added … to IF" message. */
  onAdd: (item: PaletteItem, label: string) => void;
  onCollapse?: () => void;
  /** Phones: the part a tap adds to, shown in the hint. */
  tapZone?: Zone;
}

interface Entry {
  readonly item: PaletteItem;
  readonly label: string;
  readonly tip: string;
  readonly depth?: number;
}

interface Group {
  readonly title: string;
  readonly tag: string;
  readonly kind: AtomKind;
  readonly entries: readonly Entry[];
}

/** Classes as a tree by subClassOf (a class with several parents appears under the first). */
function classEntries(vocab: Vocabulary): Entry[] {
  const names = new Set(vocab.classes.map((c) => c.name));
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const c of vocab.classes) {
    const parent = c.parents.find((p) => names.has(p));
    if (parent) children.set(parent, [...(children.get(parent) ?? []), c.name]);
    else roots.push(c.name);
  }
  const out: Entry[] = [];
  const seen = new Set<string>();
  const walk = (name: string, depth: number): void => {
    if (seen.has(name)) return;
    seen.add(name);
    const c = vocab.classes.find((x) => x.name === name);
    const tip = [c?.parents.length ? `subClassOf ${c.parents.join(', ')}` : 'top class', c?.comment].filter(Boolean).join(' · ');
    out.push({ item: { kind: 'class', predicate: name }, label: name, tip, depth });
    for (const ch of children.get(name) ?? []) walk(ch, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));
  vocab.classes.forEach((c) => walk(c.name, 0)); // cycles or odd data: still list every class
  return out;
}

function buildGroups(vocab: Vocabulary): Group[] {
  const builtinGroups: BuiltinGroup[] = ['Comparison', 'Arithmetic', 'String', 'Date'];
  return [
    { title: 'Classes', tag: 'C', kind: 'class', entries: classEntries(vocab) },
    {
      title: 'Object properties (OTP)',
      tag: 'OTP',
      kind: 'object',
      entries: vocab.objectProps.map((p) => ({
        item: { kind: 'object', predicate: p.name },
        label: p.name,
        tip: `${p.domain ?? 'any'} → ${p.range ?? 'any'}${p.comment ? ` · ${p.comment}` : ''}`,
      })),
    },
    {
      title: 'Data properties (DTP)',
      tag: 'DTP',
      kind: 'data',
      entries: vocab.dataProps.map((p) => ({
        item: { kind: 'data', predicate: p.name },
        label: p.name,
        tip: `${p.domain ?? 'any'} → ${p.range ?? 'any value'}${p.rangeGuessed ? ' (guessed from the data)' : ''}`,
      })),
    },
    ...builtinGroups.map((g): Group => ({
      title: `Built-ins: ${g}`,
      tag: 'B',
      kind: 'builtin',
      entries: BUILTINS.filter((b) => b.group === g).map((b) => ({
        item: { kind: 'builtin', predicate: b.name },
        label: `swrlb:${b.name}`,
        tip: `${b.help} Example: ${b.example}`,
      })),
    })),
    {
      title: 'Special atoms',
      tag: 'S',
      kind: 'same',
      entries: [
        { item: { kind: 'same', predicate: '' }, label: 'sameAs', tip: 'Two names for the same individual.' },
        { item: { kind: 'different', predicate: '' }, label: 'differentFrom', tip: 'Two different individuals.' },
      ],
    },
  ];
}

export function Palette({ vocab, onAdd, onCollapse, tapZone }: PaletteProps) {
  const coarse = useMedia(COARSE);
  const [query, setQuery] = useState('');
  const groups = useMemo(() => buildGroups(vocab), [vocab]);
  const q = query.trim().toLowerCase();
  const byClass = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of vocab.individuals) {
      const key = i.types[0] ?? '(no class)';
      m.set(key, [...(m.get(key) ?? []), i.name]);
    }
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [vocab]);

  return (
    <nav class="palette" aria-label="Palette">
      <div class="panel-head">
        <h2>Palette</h2>
        {onCollapse && (
          <button type="button" class="collapse-btn" title="Hide this panel" aria-label="Hide the palette" aria-expanded="true" onClick={onCollapse}>
            «
          </button>
        )}
      </div>
      <input
        type="search"
        class="search"
        placeholder="Search names…"
        aria-label="Search the palette"
        value={query}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
      />
      <p class="hint">{tapZone ? T.palette.tapHint(tapZone) : 'Drag an item into IF or THEN, or click it to add it to the selected part.'}</p>
      {groups.map((g) => {
        const entries = g.entries.filter((e) => !q || e.label.toLowerCase().includes(q));
        if (entries.length === 0) return null;
        return (
          <details key={g.title} open={!g.title.startsWith('Built-ins') || g.title === 'Built-ins: Comparison' || !!q}>
            <summary>
              {g.title} <span class="count">{entries.length}</span>
            </summary>
            <ul>
              {entries.map((e) => (
                <li key={e.label}>
                  <button
                    type="button"
                    class={`pitem kind-${e.item.kind}`}
                    style={e.depth && !q ? { paddingInlineStart: `${0.5 + e.depth}rem` } : undefined}
                    draggable={!coarse}
                    title={e.tip}
                    onDragStart={(ev) => startDrag(ev, { type: 'palette', item: e.item })}
                    onDragEnd={endDrag}
                    onClick={() => onAdd(e.item, e.label)}
                  >
                    <span class="tag" aria-hidden="true">{g.tag}</span>
                    <span class="plabel">{e.label}</span>
                    <span class="sr-only">. {e.tip}. Click to add.</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      <details>
        <summary>
          Individuals <span class="count">{vocab.individuals.length}</span>
        </summary>
        <p class="hint">Use individuals inside a slot: click a slot of a card and pick one.</p>
        {byClass.map(([cls, list]) => {
          const shown = list.filter((n) => !q || n.toLowerCase().includes(q));
          if (shown.length === 0) return null;
          return (
            <div key={cls} class="indgroup">
              <div class="indclass">{cls}</div>
              <div class="chips">
                {shown.map((n) => (
                  <span key={n} class="chip ind">{n}</span>
                ))}
              </div>
            </div>
          );
        })}
      </details>
    </nav>
  );
}
