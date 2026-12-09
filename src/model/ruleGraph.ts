// Rule -> two small graphs for the diagram view:
//   IF:   the pattern the rule looks for in the data (with its tests and calculations),
//   THEN: the facts the rule adds.
// Every part carries the number of its card (1, 2, 3 in IF; T1, T2 in THEN), so cards,
// sentence and pictures can be matched. Numbers are labels, not steps.
// Pure logic with a simple top-to-bottom layout; no DOM here, so it can be tested.

import { findBuiltin } from './builtins';
import { argText } from './swrlText';
import type { Arg, Atom, Rule, Zone } from './types';

export type NodeKind = 'entity' | 'value' | 'condition';

/** A line inside a node: a class it belongs to, a test on it, or how it is calculated. */
export interface NodeLabel {
  readonly kind: 'class' | 'test' | 'calc';
  readonly text: string;
  readonly atomId: string;
  readonly num: string;
}

export interface GraphNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly label: string;
  readonly isVariable: boolean;
  readonly varName?: string;
  readonly labels: readonly NodeLabel[];
  /** Set for condition nodes: the built-in atom they show, and its number. */
  readonly atomId?: string;
  readonly num?: string;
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
  readonly num: string;
  readonly atomId: string;
  /** property: a property atom. input: a value used in a calculation or a test. same/different: sameAs/differentFrom. */
  readonly style: 'property' | 'input' | 'same' | 'different';
}

export interface PatternGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly width: number;
  readonly height: number;
}

export interface RuleGraph {
  readonly ifPart: PatternGraph;
  readonly thenPart: PatternGraph;
}

const CHAR_W = 7.6;
const LABEL_CHAR_W = 6.8;
const COL_GAP = 44;
const ROW_GAP = 58;
const PAD = 16;
const LINE_H = 20;

const SYMBOL: Readonly<Record<string, string>> = {
  equal: '=', notEqual: '≠', lessThan: '<', lessThanOrEqual: '≤', greaterThan: '>', greaterThanOrEqual: '≥',
  add: '+', subtract: '−', multiply: '×', divide: '÷', integerDivide: 'div', mod: 'mod', pow: '**',
  stringConcat: '+',
};

/** Card number of an atom: "1", "2" in IF; "T1", "T2" in THEN. */
export function atomNumber(zone: Zone, index: number): string {
  return zone === 'body' ? String(index + 1) : `T${index + 1}`;
}

function shortArg(arg: Arg | undefined): string {
  if (!arg || arg.kind === 'empty') return '___';
  if (arg.kind === 'lit') return arg.datatype === 'xsd:string' ? `"${arg.value}"` : arg.value;
  return argText(arg);
}

/** The right-hand side of a calculating built-in, e.g. "?d × ?r" for multiply(?f, ?d, ?r). */
function calcExpression(atom: Atom): string {
  const rest = atom.args.slice(1).map(shortArg);
  const sym = SYMBOL[atom.predicate];
  if (sym && rest.length >= 2) return rest.join(` ${sym} `);
  if (atom.predicate === 'unaryMinus') return `−${rest[0] ?? '___'}`;
  return `${atom.predicate}(${rest.join(', ')})`;
}

/** Readable expression for a built-in, e.g. "?a ≥ 18" or "?f = ?d × ?r". */
export function builtinExpression(atom: Atom): string {
  const def = findBuiltin(atom.predicate);
  const a = atom.args.map(shortArg);
  const sym = SYMBOL[atom.predicate];
  if (def?.group === 'Comparison' && sym) return `${a[0]} ${sym} ${a[1]}`;
  if (def?.resultFirst) return `${a[0]} = ${calcExpression(atom)}`;
  return `${atom.predicate}(${a.join(', ')})`;
}

/** True when the built-in calculates a value into its first argument. */
export function isCalculation(atom: Atom): boolean {
  return atom.kind === 'builtin' && findBuiltin(atom.predicate)?.resultFirst === true;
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
  labels: NodeLabel[];
  atomId?: string;
  num?: string;
  order: number;
}

class Builder {
  readonly drafts = new Map<string, Draft>();
  readonly edges: GraphEdge[] = [];
  private order = 0;
  private lits = 0;

  node(id: string, init: Omit<Draft, 'id' | 'order' | 'labels'>): Draft {
    const found = this.drafts.get(id);
    if (found) return found;
    const d: Draft = { id, ...init, labels: [], order: this.order++ };
    this.drafts.set(id, d);
    return d;
  }

  /** Node for an argument. Each literal gets its own node; an empty slot shows as "___". */
  term(arg: Arg, asValue: boolean): Draft {
    const key = termKey(arg);
    if (key) {
      return this.node(key, {
        kind: asValue && arg.kind === 'var' ? 'value' : 'entity',
        label: argText(arg),
        isVariable: arg.kind === 'var',
        varName: arg.kind === 'var' ? arg.name : undefined,
      });
    }
    this.lits += 1;
    return this.node(`l:${this.lits}`, { kind: 'value', label: shortArg(arg), isVariable: false });
  }
}

function addAtom(b: Builder, a: Atom, num: string): void {
  const [x, y] = a.args;
  switch (a.kind) {
    case 'class': {
      if (x) b.term(x, false).labels.push({ kind: 'class', text: a.predicate, atomId: a.id, num });
      return;
    }
    case 'object':
    case 'data':
    case 'same':
    case 'different': {
      if (!x || !y) return;
      const from = b.term(x, false);
      const to = b.term(y, a.kind === 'data');
      const style = a.kind === 'same' ? 'same' : a.kind === 'different' ? 'different' : 'property';
      const label = a.kind === 'same' ? 'same as' : a.kind === 'different' ? 'different from' : a.predicate;
      b.edges.push({ id: a.id, from: from.id, to: to.id, label, num, atomId: a.id, style });
      return;
    }
    case 'builtin':
      addBuiltin(b, a, num);
  }
}

/**
 * A calculation (result first) puts "= formula" on its result value, with dotted arrows from its inputs.
 * A test on one value puts the test inside that value. A test on several values gets its own small node.
 */
function addBuiltin(b: Builder, a: Atom, num: string): void {
  const vars = a.args.filter((x): x is Extract<Arg, { kind: 'var' }> => x.kind === 'var');
  const first = a.args[0];
  if (isCalculation(a) && first?.kind === 'var') {
    const result = b.term(first, true);
    result.labels.push({ kind: 'calc', text: `= ${calcExpression(a)}`, atomId: a.id, num });
    a.args.slice(1).forEach((arg, i) => {
      if (arg.kind !== 'var' || arg.name === first.name) return;
      const input = b.term(arg, true);
      b.edges.push({ id: `${a.id}:${i}`, from: input.id, to: result.id, label: '', num, atomId: a.id, style: 'input' });
    });
    return;
  }
  const names = new Set(vars.map((v) => v.name));
  if (names.size === 1) {
    b.term(vars[0], true).labels.push({ kind: 'test', text: builtinExpression(a), atomId: a.id, num });
    return;
  }
  const cond = b.node(`c:${a.id}`, { kind: 'condition', label: builtinExpression(a), isVariable: false, atomId: a.id, num });
  vars.forEach((v, i) => {
    const t = b.term(v, true);
    b.edges.push({ id: `${a.id}:${i}`, from: t.id, to: cond.id, label: '', num, atomId: a.id, style: 'input' });
  });
}

function buildPattern(atoms: readonly Atom[], zone: Zone): PatternGraph {
  const b = new Builder();
  // Entities first, so a variable used as a subject is drawn as an entity even if it is also a value elsewhere.
  for (const a of atoms) {
    if (a.kind === 'class' || a.kind === 'object' || a.kind === 'same' || a.kind === 'different') {
      a.args.forEach((x) => (x.kind === 'var' || x.kind === 'ind') && b.term(x, false));
    }
    const s = a.args[0];
    if (a.kind === 'data' && s && (s.kind === 'var' || s.kind === 'ind')) b.term(s, false);
  }
  atoms.forEach((a, i) => addAtom(b, a, atomNumber(zone, i)));
  return layout([...b.drafts.values()], b.edges);
}

export function buildRuleGraph(rule: Rule): RuleGraph {
  return { ifPart: buildPattern(rule.body, 'body'), thenPart: buildPattern(rule.head, 'head') };
}

function sizeOf(d: Draft): { w: number; h: number } {
  // Each label line holds a number badge (about 28px) plus the text.
  const labelW = d.labels.reduce((m, l) => Math.max(m, (l.text.length + 2) * LABEL_CHAR_W + 34), 0);
  const condW = d.kind === 'condition' ? d.label.length * CHAR_W + 54 : 0;
  const w = Math.max(56, d.label.length * CHAR_W + 26, labelW + 12, condW);
  const h = d.kind === 'condition' ? 30 : 30 + d.labels.length * LINE_H + (d.labels.length ? 4 : 0);
  return { w, h };
}

/** Rows by longest path along the edges (cycles are cut), order inside a row by the nodes above. */
function layout(drafts: Draft[], edges: GraphEdge[]): PatternGraph {
  const level = new Map<string, number>(drafts.map((d) => [d.id, 0]));
  const directed = edges.filter((e) => e.style !== 'same' && e.style !== 'different' && e.from !== e.to);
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
  const rowWidth = new Map<number, number>();
  for (const p of placed) rowWidth.set(p.row, Math.max(rowWidth.get(p.row) ?? 0, p.x + p.w + PAD));
  const rowTop: number[] = [];
  let y = PAD;
  for (const h of rowHeights) {
    rowTop.push(y);
    y += h + ROW_GAP;
  }
  const nodes: GraphNode[] = placed.map(({ d, w, h, row, x }) => ({
    id: d.id, kind: d.kind, label: d.label, isVariable: d.isVariable, varName: d.varName,
    labels: d.labels, atomId: d.atomId, num: d.num, w, h, row,
    x: x + (width - (rowWidth.get(row) ?? width)) / 2,
    y: rowTop[row],
  }));
  const height = drafts.length ? y - ROW_GAP + PAD : 2 * PAD;
  return { nodes, edges, width: Math.max(width, 2 * PAD), height };
}
