// Rule -> a small graph for the diagram view, with a simple left-to-right layout.
// Pure logic: no DOM here, so it can be tested.

import { findBuiltin } from './builtins';
import { argText } from './swrlText';
import type { Arg, Atom, Rule, Zone } from './types';

export type NodeKind = 'entity' | 'value' | 'builtin';

export interface ClassTag {
  readonly name: string;
  readonly zone: Zone; // body = condition, head = added by the rule
  readonly atomId: string;
}

export interface GraphNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly label: string;
  /** For entities: variable or individual. */
  readonly isVariable: boolean;
  readonly varName?: string;
  readonly tags: readonly ClassTag[];
  readonly atomId?: string; // set for built-in nodes
  /** Row in the top-to-bottom layout, 0 = top. */
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface GraphEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly zone: Zone;
  readonly atomId: string;
  readonly style: 'property' | 'input' | 'result' | 'same' | 'different';
}

export interface RuleGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly width: number;
  readonly height: number;
}

const CHAR_W = 7.6;
const COL_GAP = 44;
const ROW_GAP = 58;
const PAD = 16;

const SYMBOL: Readonly<Record<string, string>> = {
  equal: '=', notEqual: '≠', lessThan: '<', lessThanOrEqual: '≤', greaterThan: '>', greaterThanOrEqual: '≥',
  add: '+', subtract: '−', multiply: '×', divide: '÷', integerDivide: 'div', mod: 'mod', pow: '^',
  stringConcat: '+',
};

function shortArg(arg: Arg | undefined): string {
  if (!arg) return '?';
  if (arg.kind === 'lit') return arg.datatype === 'xsd:string' ? `"${arg.value}"` : arg.value;
  return argText(arg);
}

/** Readable expression for a built-in, e.g. "?a ≥ 18" or "?f = ?d × ?r". */
export function builtinExpression(atom: Atom): string {
  const def = findBuiltin(atom.predicate);
  const a = atom.args.map(shortArg);
  const sym = SYMBOL[atom.predicate];
  if (def?.group === 'Comparison' && sym) return `${a[0]} ${sym} ${a[1]}`;
  if (def?.resultFirst && sym && a.length >= 3) return `${a[0]} = ${a.slice(1).join(` ${sym} `)}`;
  if (def?.resultFirst) return `${a[0]} = ${atom.predicate}(${a.slice(1).join(', ')})`;
  return `${atom.predicate}(${a.join(', ')})`;
}

function termKey(arg: Arg): string | undefined {
  if (arg.kind === 'var') return `v:${arg.name}`;
  if (arg.kind === 'ind') return `i:${arg.name}`;
  return undefined;
}

interface Draft {
  id: string;
  kind: NodeKind;
  label: string;
  isVariable: boolean;
  varName?: string;
  tags: ClassTag[];
  atomId?: string;
  order: number;
}

export function buildRuleGraph(rule: Rule): RuleGraph {
  const drafts = new Map<string, Draft>();
  const edges: GraphEdge[] = [];
  let order = 0;
  let litCount = 0;

  const node = (id: string, init: Omit<Draft, 'id' | 'order' | 'tags'>): Draft => {
    let d = drafts.get(id);
    if (!d) {
      d = { id, ...init, tags: [], order: order++ };
      drafts.set(id, d);
    }
    return d;
  };
  /** Node for an argument. Literals get their own node each time; empty slots get a "?" node. */
  const termNode = (arg: Arg, asValue: boolean): Draft => {
    const key = termKey(arg);
    if (key) {
      return node(key, {
        kind: asValue && arg.kind === 'var' ? 'value' : 'entity',
        label: argText(arg),
        isVariable: arg.kind === 'var',
        varName: arg.kind === 'var' ? arg.name : undefined,
      });
    }
    litCount += 1;
    return node(`l:${litCount}`, { kind: 'value', label: shortArg(arg) || '___', isVariable: false });
  };

  const atoms: [Atom, Zone][] = [...rule.body.map((a): [Atom, Zone] => [a, 'body']), ...rule.head.map((a): [Atom, Zone] => [a, 'head'])];
  // Entities first, so a variable used as subject is an entity even if it is also a value elsewhere.
  for (const [a] of atoms) {
    if (a.kind === 'class' || a.kind === 'object' || a.kind === 'same' || a.kind === 'different') {
      a.args.forEach((x) => x.kind !== 'lit' && x.kind !== 'empty' && termNode(x, false));
    }
    if (a.kind === 'data' && a.args[0] && a.args[0].kind !== 'lit') termNode(a.args[0], false);
  }

  for (const [a, zone] of atoms) {
    const [x, y] = a.args;
    switch (a.kind) {
      case 'class': {
        const n = x ? termNode(x, false) : undefined;
        n?.tags.push({ name: a.predicate, zone, atomId: a.id });
        break;
      }
      case 'object':
      case 'data':
      case 'same':
      case 'different': {
        if (!x || !y) break;
        const from = termNode(x, false);
        const to = termNode(y, a.kind === 'data');
        const style = a.kind === 'same' ? 'same' : a.kind === 'different' ? 'different' : 'property';
        const label = a.kind === 'same' ? 'sameAs' : a.kind === 'different' ? 'differentFrom' : a.predicate;
        edges.push({ id: a.id, from: from.id, to: to.id, label, zone, atomId: a.id, style });
        break;
      }
      case 'builtin': {
        const b = node(`b:${a.id}`, { kind: 'builtin', label: builtinExpression(a), isVariable: false, atomId: a.id });
        const def = findBuiltin(a.predicate);
        a.args.forEach((arg, i) => {
          if (arg.kind !== 'var') return; // literals are shown inside the expression
          const t = termNode(arg, true);
          const isResult = def?.resultFirst === true && i === 0;
          edges.push(
            isResult
              ? { id: `${a.id}:${i}`, from: b.id, to: t.id, label: '', zone, atomId: a.id, style: 'result' }
              : { id: `${a.id}:${i}`, from: t.id, to: b.id, label: '', zone, atomId: a.id, style: 'input' },
          );
        });
        break;
      }
    }
  }
  return layout([...drafts.values()], edges);
}

function sizeOf(d: Draft): { w: number; h: number } {
  const tagW = d.tags.reduce((m, t) => Math.max(m, (t.name.length + 2) * 6.6 + 14), 0);
  const w = Math.max(56, d.label.length * CHAR_W + 26, tagW + 16);
  const h = d.kind === 'entity' ? 30 + d.tags.length * 20 : 30;
  return { w, h };
}

/** Rows by longest path along the edges (cycles are cut), order inside a row by the nodes above. Top to bottom. */
function layout(drafts: Draft[], edges: GraphEdge[]): RuleGraph {
  const level = new Map<string, number>(drafts.map((d) => [d.id, 0]));
  const directed = edges.filter((e) => e.style !== 'same' && e.style !== 'different' && e.from !== e.to);
  // Relax edges: at most |nodes| rounds, so cycles stop.
  for (let round = 0; round < drafts.length; round++) {
    let changed = false;
    for (const e of directed) {
      const want = (level.get(e.from) ?? 0) + 1;
      if (want > (level.get(e.to) ?? 0) && want <= drafts.length) {
        level.set(e.to, want);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const rows = new Map<number, Draft[]>();
  for (const d of drafts) {
    const l = level.get(d.id) ?? 0;
    rows.set(l, [...(rows.get(l) ?? []), d]);
  }
  const rowKeys = [...rows.keys()].sort((a, b) => a - b);
  const centerOf = new Map<string, number>();
  const placed: { d: Draft; w: number; h: number; row: number; x: number }[] = [];
  const rowHeights: number[] = [];
  let width = 0;
  rowKeys.forEach((k, ri) => {
    // Order by the average position of the nodes that point here, then by first use.
    const score = (d: Draft): number => {
      const xs = directed.filter((e) => e.to === d.id && centerOf.has(e.from)).map((e) => centerOf.get(e.from) as number);
      return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : d.order * 1000;
    };
    const sorted = [...(rows.get(k) ?? [])].sort((a, b) => score(a) - score(b) || a.order - b.order);
    let x = PAD;
    let rowH = 0;
    for (const d of sorted) {
      const { w, h } = sizeOf(d);
      placed.push({ d, w, h, row: ri, x });
      centerOf.set(d.id, x + w / 2);
      x += w + COL_GAP;
      rowH = Math.max(rowH, h);
    }
    width = Math.max(width, x - COL_GAP + PAD);
    rowHeights.push(rowH);
  });
  // Center every row in the drawing.
  const rowWidth = new Map<number, number>();
  for (const p of placed) rowWidth.set(p.row, Math.max(rowWidth.get(p.row) ?? 0, p.x + p.w + PAD));
  const rowTop: number[] = [];
  let y = PAD + 14;
  for (const h of rowHeights) {
    rowTop.push(y);
    y += h + ROW_GAP;
  }
  const nodes: GraphNode[] = placed.map(({ d, w, h, row, x }) => ({
    id: d.id, kind: d.kind, label: d.label, isVariable: d.isVariable, varName: d.varName,
    tags: d.tags, atomId: d.atomId, w, h, row,
    x: x + (width - (rowWidth.get(row) ?? width)) / 2,
    y: rowTop[row],
  }));
  const height = drafts.length ? y - ROW_GAP + PAD : 2 * PAD;
  return { nodes, edges, width: Math.max(width, 2 * PAD), height };
}
