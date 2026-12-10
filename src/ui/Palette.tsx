import { useMemo, useState } from 'preact/hooks';
import { BUILTINS, type BuiltinGroup } from '../model/builtins';
import type { AtomKind, PaletteItem, Vocabulary, Zone } from '../model/types';
import { endDrag, startDrag } from './drag';
import { COARSE, useMedia } from './media';
import { code, plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import type { I18n } from '../i18n/i18n';
import { builtinTip } from './AtomCard';
import { Rich } from './Rich';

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
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly kind: AtomKind;
  readonly entries: readonly Entry[];
}

/** Classes as a tree by subClassOf (a class with several parents appears under the first). */
function classEntries(i: I18n, vocab: Vocabulary): Entry[] {
  const { t } = i;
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
    const tip = [c?.parents.length ? t.palette.subClassOf(code(c.parents.join(', '))) : t.palette.topClass, c?.comment].filter(Boolean).join(' · ');
    out.push({ item: { kind: 'class', predicate: name }, label: name, tip, depth });
    for (const ch of children.get(name) ?? []) walk(ch, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));
  vocab.classes.forEach((c) => walk(c.name, 0)); // cycles or odd data: still list every class
  return out;
}

function buildGroups(i: I18n, vocab: Vocabulary): Group[] {
  const { t } = i;
  const p = t.palette;
  const builtinGroups: BuiltinGroup[] = ['Comparison', 'Arithmetic', 'String', 'Date'];
  const name = (n: string | undefined, fallback: string): string => (n ? code(n) : fallback);
  return [
    { id: 'classes', title: p.classes, tag: 'C', kind: 'class', entries: classEntries(i, vocab) },
    {
      id: 'object',
      title: p.objectProps,
      tag: 'OTP',
      kind: 'object',
      entries: vocab.objectProps.map((o) => ({
        item: { kind: 'object', predicate: o.name },
        label: o.name,
        tip: `${code(`${name(o.domain, p.any)} → ${name(o.range, p.any)}`)}${o.comment ? ` · ${o.comment}` : ''}`,
      })),
    },
    {
      id: 'data',
      title: p.dataProps,
      tag: 'DTP',
      kind: 'data',
      entries: vocab.dataProps.map((d) => ({
        item: { kind: 'data', predicate: d.name },
        label: d.name,
        tip: `${name(d.domain, p.any)} → ${name(d.range, p.anyValue)}${d.rangeGuessed ? ` ${p.guessed}` : ''}`,
      })),
    },
    ...builtinGroups.map((g): Group => ({
      id: `builtin-${g}`,
      title: p.builtins[g],
      tag: 'B',
      kind: 'builtin',
      entries: BUILTINS.filter((b) => b.group === g).map((b) => ({
        item: { kind: 'builtin', predicate: b.name },
        label: `swrlb:${b.name}`,
        tip: builtinTip(i, b.name) ?? '',
      })),
    })),
    {
      id: 'special',
      title: p.special,
      tag: 'S',
      kind: 'same',
      entries: [
        { item: { kind: 'same', predicate: '' }, label: 'sameAs', tip: p.sameTip },
        { item: { kind: 'different', predicate: '' }, label: 'differentFrom', tip: p.differentTip },
      ],
    },
  ];
}

export function Palette({ vocab, onAdd, onCollapse, tapZone }: PaletteProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const coarse = useMedia(COARSE);
  const [query, setQuery] = useState('');
  const groups = useMemo(() => buildGroups(i18n, vocab), [i18n, vocab]);
  const q = query.trim().toLowerCase();
  const byClass = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of vocab.individuals) {
      const key = i.types[0] ?? '';
      m.set(key, [...(m.get(key) ?? []), i.name]);
    }
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [vocab]);

  return (
    <nav class="palette" aria-label={t.palette.title}>
      <div class="panel-head">
        <h2>{t.palette.title}</h2>
        {onCollapse && (
          <button type="button" class="collapse-btn" title={t.panels.hidePanel} aria-label={t.panels.hidePalette} aria-expanded="true" onClick={onCollapse}>
            {i18n.dir === 'rtl' ? '»' : '«'}
          </button>
        )}
      </div>
      <input
        type="search"
        class="search"
        dir="auto"
        placeholder={t.palette.search}
        aria-label={t.palette.searchLabel}
        value={query}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
      />
      <p class="hint"><Rich text={tapZone ? t.palette.tapHint(tapZone === 'body' ? t.zone.if : t.zone.then) : t.palette.hint} /></p>
      {groups.map((g) => {
        const entries = g.entries.filter((e) => !q || e.label.toLowerCase().includes(q));
        if (entries.length === 0) return null;
        return (
          <details key={g.id} open={!g.id.startsWith('builtin-') || g.id === 'builtin-Comparison' || !!q}>
            <summary>
              <Rich text={g.title} /> <span class="count">{i18n.num(entries.length)}</span>
            </summary>
            <ul>
              {entries.map((e) => (
                <li key={e.label}>
                  <button
                    type="button"
                    class={`pitem kind-${e.item.kind}`}
                    style={e.depth && !q ? { paddingInlineStart: `${0.5 + e.depth}rem` } : undefined}
                    draggable={!coarse}
                    title={plain(e.tip)}
                    onDragStart={(ev) => startDrag(ev, { type: 'palette', item: e.item })}
                    onDragEnd={endDrag}
                    onClick={() => onAdd(e.item, e.label)}
                  >
                    <span class="tag" aria-hidden="true">{g.tag}</span>
                    <span class="plabel">{e.label}</span>
                    <span class="sr-only">. {plain(e.tip)}. {t.palette.clickToAdd}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      <details>
        <summary>
          <Rich text={t.palette.individuals} /> <span class="count">{i18n.num(vocab.individuals.length)}</span>
        </summary>
        <p class="hint"><Rich text={t.palette.individualsHint} /></p>
        {byClass.map(([cls, list]) => {
          const shown = list.filter((n) => !q || n.toLowerCase().includes(q));
          if (shown.length === 0) return null;
          return (
            <div key={cls} class="indgroup">
              <div class="indclass">{cls ? <bdi dir="ltr">{cls}</bdi> : t.palette.noClass}</div>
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
