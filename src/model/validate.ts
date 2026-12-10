// Rule checks. Each message says what is wrong, why, and how to fix it.

import { findBuiltin } from './builtins';
import { argText } from './swrlText';
import type { Arg, Atom, Rule, Vocabulary } from './types';

export type Severity = 'error' | 'warning' | 'info';

/**
 * The values each check reports. Strings are never-translated tokens (names, variables, built-ins);
 * string lists are shown as a list in the reader's language. The UI turns them into text (src/i18n).
 */
export interface CheckParams {
  readonly nameMissing: Record<string, never>;
  readonly nameDuplicate: { readonly name: string };
  readonly nameSpaces: Record<string, never>;
  readonly ifEmpty: Record<string, never>;
  readonly thenEmpty: Record<string, never>;
  readonly unknownName: { readonly name: string };
  readonly unknownBuiltin: { readonly builtin: string };
  readonly builtinInThen: { readonly atom: string };
  /** max: null when there is no upper limit. */
  readonly arity: { readonly atom: string; readonly min: number; readonly max: number | null; readonly has: number };
  readonly emptySlot: { readonly atom: string; readonly slot: number };
  readonly unknownIndividual: { readonly name: string };
  readonly litInObjectSlot: { readonly atom: string; readonly value: string };
  readonly litInIndividualSlot: { readonly atom: string; readonly value: string };
  readonly indInDataSlot: { readonly atom: string; readonly ind: string };
  readonly indInBuiltinSlot: { readonly atom: string; readonly ind: string };
  readonly rangeMismatch: { readonly atom: string; readonly range: string; readonly datatype: string };
  readonly orderFine: { readonly vars: readonly string[]; readonly by: readonly string[]; readonly n: number };
  readonly resultBound: { readonly builtin: string; readonly v: string; readonly example: string };
  readonly usedBeforeComputed: { readonly builtin: string; readonly v: string; readonly later: string };
  readonly neverBound: { readonly builtin: string; readonly v: string };
  readonly headVarUnbound: { readonly v: string };
  readonly numericOnText: { readonly builtin: string; readonly v: string };
  readonly dateCompare: { readonly builtin: string };
  readonly usedOnce: { readonly vars: readonly string[]; readonly n: number };
}

export type CheckKey = keyof CheckParams;

interface MessageBase {
  /** Error code shown to the student, e.g. E03. Never translated. */
  readonly code: string;
  readonly severity: Severity;
  readonly atomId?: string;
  /** Slug of the matching entry in the course dictionary. */
  readonly slug?: string;
}

/** A check result as data; the text comes from the language catalog. */
export type Message = { [K in CheckKey]: MessageBase & { readonly key: K; readonly params: CheckParams[K] } }[CheckKey];

export const DICTIONARY_BASE = 'https://mohammad007kh.github.io/semantic-web-dictionary/term/';

const NUMERIC = new Set(['xsd:int', 'xsd:integer', 'xsd:double', 'xsd:decimal', 'xsd:float', 'xsd:long', 'xsd:short']);

function msg<K extends CheckKey>(
  code: string,
  severity: Severity,
  key: K,
  params: CheckParams[K],
  slug?: string,
  atomId?: string,
): Message {
  return { code, severity, key, params, slug, atomId } as Message;
}

const NONE: Record<string, never> = {};

function label(atom: Atom): string {
  if (atom.kind === 'builtin') return `swrlb:${atom.predicate}`;
  if (atom.kind === 'same') return 'sameAs';
  if (atom.kind === 'different') return 'differentFrom';
  return atom.predicate;
}

function checkName(rule: Rule, all: readonly Rule[]): Message[] {
  const name = rule.name.trim();
  if (!name) {
    return [msg('E01', 'error', 'nameMissing', NONE, 'swrltab')];
  }
  if (all.some((r) => r.id !== rule.id && r.name.trim() === name)) {
    return [msg('E01', 'error', 'nameDuplicate', { name }, 'swrltab')];
  }
  if (/\s/.test(name)) {
    return [msg('W08', 'warning', 'nameSpaces', NONE, 'swrltab')];
  }
  return [];
}

function checkEmpty(rule: Rule): Message[] {
  const out: Message[] = [];
  if (rule.body.length === 0) out.push(msg('E02', 'error', 'ifEmpty', NONE, 'atom'));
  if (rule.head.length === 0) out.push(msg('E02', 'error', 'thenEmpty', NONE, 'atom'));
  return out;
}

function expectedArity(atom: Atom): [number, number] {
  if (atom.kind === 'class') return [1, 1];
  if (atom.kind === 'builtin') {
    const def = findBuiltin(atom.predicate);
    return def ? [def.minArgs, def.maxArgs] : [1, Infinity];
  }
  return [2, 2];
}

function checkAtomShape(atom: Atom, vocab: Vocabulary, inHead: boolean): Message[] {
  const out: Message[] = [];
  const name = label(atom);
  const known =
    atom.kind === 'class'
      ? vocab.classes.some((c) => c.name === atom.predicate)
      : atom.kind === 'object'
        ? vocab.objectProps.some((p) => p.name === atom.predicate)
        : atom.kind === 'data'
          ? vocab.dataProps.some((p) => p.name === atom.predicate)
          : true;
  if (!known) {
    out.push(msg('E04', 'error', 'unknownName', { name: atom.predicate }, 'declaration', atom.id));
  }
  if (atom.kind === 'builtin' && !findBuiltin(atom.predicate)) {
    out.push(msg('E10', 'error', 'unknownBuiltin', { builtin: `swrlb:${atom.predicate}` }, 'built-in', atom.id));
  }
  if (atom.kind === 'builtin' && inHead) {
    out.push(msg('E08', 'error', 'builtinInThen', { atom: name }, 'built-in', atom.id));
  }
  const [min, max] = expectedArity(atom);
  if (atom.args.length < min || atom.args.length > max) {
    out.push(msg('E05', 'error', 'arity', { atom: name, min, max: max === Infinity ? null : max, has: atom.args.length }, 'atom', atom.id));
  }
  atom.args.forEach((arg, i) => out.push(...checkArg(atom, arg, i, vocab)));
  return out;
}

function checkArg(atom: Atom, arg: Arg, i: number, vocab: Vocabulary): Message[] {
  const name = label(atom);
  if (arg.kind === 'empty') {
    return [msg('E05', 'error', 'emptySlot', { atom: name, slot: i + 1 }, 'atom', atom.id)];
  }
  if (arg.kind === 'ind' && !vocab.individuals.some((x) => x.name === arg.name)) {
    return [msg('E04', 'error', 'unknownIndividual', { name: arg.name }, 'declaration', atom.id)];
  }
  const individualSlot = atom.kind === 'class' || atom.kind === 'object' || atom.kind === 'same' || atom.kind === 'different' || (atom.kind === 'data' && i === 0);
  if (individualSlot && arg.kind === 'lit') {
    const key = atom.kind === 'object' ? 'litInObjectSlot' : 'litInIndividualSlot';
    return [msg('E06', 'error', key, { atom: name, value: argText(arg) }, 'object-vs-data-property-atom', atom.id)];
  }
  const valueSlot = atom.kind === 'builtin' || (atom.kind === 'data' && i === 1);
  if (valueSlot && arg.kind === 'ind') {
    const key = atom.kind === 'data' ? 'indInDataSlot' : 'indInBuiltinSlot';
    return [msg('E07', 'error', key, { atom: name, ind: arg.name }, 'object-vs-data-property-atom', atom.id)];
  }
  if (atom.kind === 'data' && i === 1 && arg.kind === 'lit') {
    const range = vocab.dataProps.find((p) => p.name === atom.predicate)?.range;
    if (range && range !== arg.datatype && range !== 'rdfs:Literal') {
      return [msg('W03', 'warning', 'rangeMismatch', { atom: name, range, datatype: arg.datatype }, 'typed-literal-datatype', atom.id)];
    }
  }
  return [];
}

/** Datatype of each variable that is the value of a data property atom in the body. */
function varTypes(rule: Rule, vocab: Vocabulary): Map<string, string> {
  const types = new Map<string, string>();
  for (const atom of rule.body) {
    const v = atom.args[1];
    if (atom.kind !== 'data' || v?.kind !== 'var') continue;
    const range = vocab.dataProps.find((p) => p.name === atom.predicate)?.range;
    if (range) types.set(v.name, range);
  }
  return types;
}

/**
 * I05: a built-in written above the atoms that give its values. This is fine, and students often
 * expect an error here, so say why it is fine.
 */
function explainEarlyBuiltins(rule: Rule): Message[] {
  const out: Message[] = [];
  rule.body.forEach((b, pos) => {
    if (b.kind !== 'builtin') return;
    const def = findBuiltin(b.predicate);
    const inputs = b.args.filter((a, i) => a.kind === 'var' && !(def?.resultFirst === true && i === 0));
    const names = [...new Set(inputs.map((a) => (a.kind === 'var' ? a.name : '')))];
    const later = names.flatMap((n) => {
      const binders = rule.body.filter((a) => a.kind !== 'builtin' && a.args.some((x) => x.kind === 'var' && x.name === n));
      const firstPos = binders.length ? rule.body.indexOf(binders[0]) : -1;
      return firstPos > pos ? [{ n, by: binders[0].predicate }] : [];
    });
    if (later.length === 0) return;
    const vars = later.map((l) => `?${l.n}`);
    const by = [...new Set(later.map((l) => l.by))];
    out.push(msg('I05', 'info', 'orderFine', { vars, by, n: later.length }, 'result-first-convention', b.id));
  });
  return out;
}

function checkBindings(rule: Rule, vocab: Vocabulary): Message[] {
  const out: Message[] = [];
  const fromAtoms = new Set<string>();
  for (const atom of rule.body) {
    if (atom.kind === 'builtin') continue;
    for (const a of atom.args) if (a.kind === 'var') fromAtoms.add(a.name);
  }
  const builtins = rule.body.filter((a) => a.kind === 'builtin');
  const bound = new Set(fromAtoms);
  const boundBy = new Map<string, number>(); // var -> index of built-in that binds it
  builtins.forEach((b, idx) => {
    const def = findBuiltin(b.predicate);
    const first = b.args[0];
    if (def?.resultFirst && first?.kind === 'var' && !fromAtoms.has(first.name)) boundBy.set(first.name, idx);
  });

  // Built-ins run in the order they are written, after the other atoms.
  builtins.forEach((b, idx) => {
    const def = findBuiltin(b.predicate);
    b.args.forEach((arg, i) => {
      if (arg.kind !== 'var') return;
      const isResult = def?.resultFirst === true && i === 0;
      if (isResult) {
        if (fromAtoms.has(arg.name)) {
          out.push(msg('W01', 'warning', 'resultBound', { builtin: `swrlb:${b.predicate}`, v: `?${arg.name}`, example: `swrlb:${b.predicate}(?result, ?x, ?y)` }, 'result-first-convention', b.id));
        }
        return;
      }
      if (bound.has(arg.name)) return;
      const later = boundBy.get(arg.name);
      if (later !== undefined && later > idx) {
        out.push(msg('W07', 'warning', 'usedBeforeComputed', { builtin: `swrlb:${b.predicate}`, v: `?${arg.name}`, later: `swrlb:${builtins[later].predicate}` }, 'result-first-convention', b.id));
      } else {
        out.push(msg('E09', 'error', 'neverBound', { builtin: `swrlb:${b.predicate}`, v: `?${arg.name}` }, 'result-first-convention', b.id));
      }
    });
    const first = b.args[0];
    if (def?.resultFirst && first?.kind === 'var') bound.add(first.name);
  });

  out.push(...explainEarlyBuiltins(rule));

  // Variables in THEN must get a value in IF (SWRL cannot create new individuals).
  const allBound = new Set([...bound, ...boundBy.keys()]);
  const reported = new Set<string>();
  for (const atom of rule.head) {
    for (const a of atom.args) {
      if (a.kind !== 'var' || allBound.has(a.name) || reported.has(a.name)) continue;
      reported.add(a.name);
      out.push(msg('E03', 'error', 'headVarUnbound', { v: `?${a.name}` }, 'safe-rule', atom.id));
    }
  }

  // Numeric built-ins on text values silently return nothing.
  const types = varTypes(rule, vocab);
  for (const b of builtins) {
    const def = findBuiltin(b.predicate);
    if (!def || def.group === 'String' || def.group === 'Date') continue;
    if (def.group === 'Comparison' && !b.args.some((x) => x.kind === 'lit' && NUMERIC.has(x.datatype))) continue;
    for (const a of b.args) {
      if (a.kind === 'var' && types.get(a.name) === 'xsd:string') {
        out.push(msg('W02', 'warning', 'numericOnText', { builtin: `swrlb:${b.predicate}`, v: `?${a.name}` }, 'silent-literal-type-failure', b.id));
      }
    }
  }
  // SWRLAPI's Drools engine cannot order dates: the built-in throws and the run stops
  // (verified with SWRLAPI 2.0.11, see docs/VERIFICATION.md).
  for (const b of builtins) {
    if (!ORDERING.has(b.predicate)) continue;
    const dated = b.args.some((x) => (x.kind === 'lit' && DATES.has(x.datatype)) || (x.kind === 'var' && DATES.has(types.get(x.name) ?? '')));
    if (dated) {
      out.push(msg('W09', 'warning', 'dateCompare', { builtin: `swrlb:${b.predicate}` }, 'silent-literal-type-failure', b.id));
    }
  }
  return out;
}

const ORDERING: ReadonlySet<string> = new Set(['lessThan', 'lessThanOrEqual', 'greaterThan', 'greaterThanOrEqual']);
const DATES: ReadonlySet<string> = new Set(['xsd:date', 'xsd:dateTime']);

function checkUnused(rule: Rule): Message[] {
  const count = new Map<string, number>();
  for (const atom of [...rule.body, ...rule.head]) {
    for (const a of atom.args) if (a.kind === 'var') count.set(a.name, (count.get(a.name) ?? 0) + 1);
  }
  const once = [...count].filter(([, n]) => n === 1).map(([v]) => `?${v}`);
  if (once.length === 0) return [];
  return [msg('I04', 'info', 'usedOnce', { vars: once, n: once.length }, 'variable')];
}

export function validateRule(rule: Rule, all: readonly Rule[], vocab: Vocabulary): Message[] {
  const messages = [
    ...checkName(rule, all),
    ...checkEmpty(rule),
    ...rule.body.flatMap((a) => checkAtomShape(a, vocab, false)),
    ...rule.head.flatMap((a) => checkAtomShape(a, vocab, true)),
    ...checkBindings(rule, vocab),
    ...checkUnused(rule),
  ];
  const order: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  return [...messages].sort((a, b) => order[a.severity] - order[b.severity]);
}

export function hasErrors(messages: readonly Message[]): boolean {
  return messages.some((m) => m.severity === 'error');
}

/** The first error, for the one-line status (like the bottom line of the Protégé rule editor). None: the rule is valid. */
export function firstError(messages: readonly Message[]): Message | undefined {
  return messages.find((m) => m.severity === 'error');
}
