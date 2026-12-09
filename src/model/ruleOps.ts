// Pure, immutable operations on rules. Every function returns a new object.

import { findBuiltin, initialArity } from './builtins';
import type { Arg, Atom, PaletteItem, Rule, Vocabulary, Zone } from './types';
import { EMPTY } from './types';

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

const lowerFirst = (s: string): string => (s ? s.charAt(0).toLowerCase() : '');

/** Default variable for a class: Member -> m. */
export function varForClass(className: string | undefined): string {
  const clean = (className ?? '').replace(/[^A-Za-z0-9_]/g, '');
  return lowerFirst(clean) || 'x';
}

/** Default value variable for a data property: hasAge -> a, dueDate -> d. */
export function varForProperty(propName: string, avoid: string): string {
  const stripped = propName.replace(/^(has|is|get)(?=[A-Z_])/, '').replace(/^_+/, '');
  const clean = stripped.replace(/[^A-Za-z0-9_]/g, '') || 'v';
  const one = lowerFirst(clean);
  if (one !== avoid) return one;
  const two = clean.slice(0, 2).toLowerCase();
  return two !== avoid && two.length === 2 ? two : `${one}2`;
}

const v = (name: string): Arg => ({ kind: 'var', name });

/** All super classes of a class, the class included. */
export function ancestorsOf(vocab: Vocabulary, cls: string): Set<string> {
  const out = new Set<string>();
  const stack = [cls];
  while (stack.length > 0) {
    const c = stack.pop() as string;
    if (out.has(c)) continue;
    out.add(c);
    stack.push(...(vocab.classes.find((x) => x.name === c)?.parents ?? []));
  }
  return out;
}

/** Same class, or one is a sub class of the other. */
function related(vocab: Vocabulary, a: string, b: string): boolean {
  return ancestorsOf(vocab, a).has(b) || ancestorsOf(vocab, b).has(a);
}

/** The class each variable stands for, from class atoms and property domains/ranges. */
function typedVariables(rule: Rule, vocab: Vocabulary): Map<string, string> {
  const types = new Map<string, string>();
  const note = (arg: Arg | undefined, cls: string | undefined): void => {
    if (arg?.kind === 'var' && cls && !types.has(arg.name)) types.set(arg.name, cls);
  };
  const atoms = [...rule.body, ...rule.head];
  for (const a of atoms) if (a.kind === 'class') note(a.args[0], a.predicate);
  for (const a of atoms) {
    if (a.kind === 'object') {
      const p = vocab.objectProps.find((x) => x.name === a.predicate);
      note(a.args[0], p?.domain);
      note(a.args[1], p?.range);
    } else if (a.kind === 'data') {
      note(a.args[0], vocab.dataProps.find((x) => x.name === a.predicate)?.domain);
    }
  }
  return types;
}

function unique(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}${i}`)) i += 1;
  return `${base}${i}`;
}

/**
 * Default variables for a new card. A variable already used for the same class (or a sub or
 * super class) is reused, so Book(?b) then LongBook gives LongBook(?b). New names never clash
 * with variables of the rule.
 */
function defaults(vocab: Vocabulary, rule: Rule | undefined) {
  const types = rule ? typedVariables(rule, vocab) : new Map<string, string>();
  const taken = new Set(rule ? variablesOf(rule) : []);
  const forClass = (cls: string | undefined, not: ReadonlySet<string> = new Set()): string => {
    if (cls) {
      for (const [name, t] of types) if (!not.has(name) && related(vocab, cls, t)) return name;
    }
    const name = unique(varForClass(cls), new Set([...taken, ...not]));
    taken.add(name);
    if (cls) types.set(name, cls);
    return name;
  };
  return { forClass, taken };
}

/** Build a new atom card for a palette item, with sensible default variables. */
export function atomFromItem(item: PaletteItem, vocab: Vocabulary, rule?: Rule): Atom {
  const id = newId('a');
  const d = defaults(vocab, rule);
  switch (item.kind) {
    case 'class':
      return { id, kind: 'class', predicate: item.predicate, args: [v(d.forClass(item.predicate))] };
    case 'object': {
      const p = vocab.objectProps.find((x) => x.name === item.predicate);
      const subj = d.forClass(p?.domain);
      const obj = d.forClass(p?.range ?? 'y', new Set([subj]));
      return { id, kind: 'object', predicate: item.predicate, args: [v(subj), v(obj)] };
    }
    case 'data': {
      const p = vocab.dataProps.find((x) => x.name === item.predicate);
      const subj = d.forClass(p?.domain);
      const value = unique(varForProperty(item.predicate, subj), d.taken);
      return { id, kind: 'data', predicate: item.predicate, args: [v(subj), v(value)] };
    }
    case 'builtin': {
      const def = findBuiltin(item.predicate);
      const n = def ? initialArity(def) : 2;
      return { id, kind: 'builtin', predicate: item.predicate, args: Array.from({ length: n }, () => EMPTY) };
    }
    case 'same':
    case 'different':
      return { id, kind: item.kind, predicate: '', args: [EMPTY, EMPTY] };
  }
}

export function emptyRule(existing: readonly Rule[]): Rule {
  let n = existing.length + 1;
  const names = new Set(existing.map((r) => r.name));
  while (names.has(`R${n}_NewRule`)) n += 1;
  return { id: newId('r'), name: `R${n}_NewRule`, comment: '', enabled: true, body: [], head: [] };
}

export function cloneRule(rule: Rule, existing: readonly Rule[]): Rule {
  const names = new Set(existing.map((r) => r.name));
  let name = `${rule.name}_copy`;
  let i = 2;
  while (names.has(name)) name = `${rule.name}_copy${i++}`;
  const copyAtom = (a: Atom): Atom => ({ ...a, id: newId('a') });
  return { ...rule, id: newId('r'), name, body: rule.body.map(copyAtom), head: rule.head.map(copyAtom) };
}

export function addAtom(rule: Rule, zone: Zone, atom: Atom, index?: number): Rule {
  const list = rule[zone];
  const at = index === undefined ? list.length : Math.max(0, Math.min(index, list.length));
  return { ...rule, [zone]: [...list.slice(0, at), atom, ...list.slice(at)] };
}

export function removeAtom(rule: Rule, atomId: string): Rule {
  return {
    ...rule,
    body: rule.body.filter((a) => a.id !== atomId),
    head: rule.head.filter((a) => a.id !== atomId),
  };
}

export function findAtom(rule: Rule, atomId: string): { zone: Zone; index: number; atom: Atom } | undefined {
  for (const zone of ['body', 'head'] as const) {
    const index = rule[zone].findIndex((a) => a.id === atomId);
    if (index >= 0) return { zone, index, atom: rule[zone][index] };
  }
  return undefined;
}

/** Move an atom to a zone and position (works inside one zone and between zones). */
export function moveAtom(rule: Rule, atomId: string, toZone: Zone, toIndex: number): Rule {
  const found = findAtom(rule, atomId);
  if (!found) return rule;
  const without = removeAtom(rule, atomId);
  const adjusted = found.zone === toZone && found.index < toIndex ? toIndex - 1 : toIndex;
  return addAtom(without, toZone, found.atom, adjusted);
}

/** Move up (-1) or down (+1) inside its zone. */
export function shiftAtom(rule: Rule, atomId: string, delta: -1 | 1): Rule {
  const found = findAtom(rule, atomId);
  if (!found) return rule;
  const target = found.index + delta;
  if (target < 0 || target >= rule[found.zone].length) return rule;
  const list = [...rule[found.zone]];
  [list[found.index], list[target]] = [list[target], list[found.index]];
  return { ...rule, [found.zone]: list };
}

export function duplicateAtom(rule: Rule, atomId: string): Rule {
  const found = findAtom(rule, atomId);
  if (!found) return rule;
  return addAtom(rule, found.zone, { ...found.atom, id: newId('a') }, found.index + 1);
}

export function mapAtom(rule: Rule, atomId: string, fn: (a: Atom) => Atom): Rule {
  const map = (list: readonly Atom[]): Atom[] => list.map((a) => (a.id === atomId ? fn(a) : a));
  return { ...rule, body: map(rule.body), head: map(rule.head) };
}

export function setArg(rule: Rule, atomId: string, index: number, arg: Arg): Rule {
  return mapAtom(rule, atomId, (a) => ({ ...a, args: a.args.map((x, i) => (i === index ? arg : x)) }));
}

export function addArg(rule: Rule, atomId: string): Rule {
  return mapAtom(rule, atomId, (a) => ({ ...a, args: [...a.args, EMPTY] }));
}

export function removeLastArg(rule: Rule, atomId: string): Rule {
  return mapAtom(rule, atomId, (a) => ({ ...a, args: a.args.slice(0, -1) }));
}

/** All variable names used in a rule, in order of first use. */
export function variablesOf(rule: Rule): string[] {
  const seen: string[] = [];
  for (const atom of [...rule.body, ...rule.head]) {
    for (const arg of atom.args) {
      if (arg.kind === 'var' && !seen.includes(arg.name)) seen.push(arg.name);
    }
  }
  return seen;
}

/** Replace every use of a variable in the rule. */
export function renameVariable(rule: Rule, from: string, to: string): Rule {
  const fix = (a: Atom): Atom => ({
    ...a,
    args: a.args.map((x) => (x.kind === 'var' && x.name === from ? { kind: 'var', name: to } : x)),
  });
  return { ...rule, body: rule.body.map(fix), head: rule.head.map(fix) };
}

const lit = (value: string, datatype: Extract<Arg, { kind: 'lit' }>['datatype']): Arg => ({
  kind: 'lit',
  value,
  datatype,
});
const atom = (kind: Atom['kind'], predicate: string, args: Arg[]): Atom => ({
  id: newId('a'),
  kind,
  predicate,
  args,
});

/** Two example rules on the library sample, shown on first start. */
export function exampleRules(): Rule[] {
  return [
    {
      id: newId('r'),
      name: 'R1_AdultMember',
      comment: 'A member aged 18 or more is an adult.',
      enabled: true,
      body: [
        atom('class', 'Member', [v('m')]),
        atom('data', 'hasAge', [v('m'), v('a')]),
        atom('builtin', 'greaterThanOrEqual', [v('a'), lit('18', 'xsd:int')]),
      ],
      head: [atom('class', 'Adult', [v('m')])],
    },
    {
      id: newId('r'),
      name: 'R2_LateFine',
      comment: 'Fine = days late x fine per day.',
      enabled: true,
      body: [
        atom('class', 'Member', [v('m')]),
        atom('object', 'hasLoan', [v('m'), v('l')]),
        atom('data', 'daysLate', [v('l'), v('d')]),
        atom('data', 'finePerDay', [v('l'), v('r')]),
        atom('builtin', 'greaterThan', [v('d'), lit('0', 'xsd:int')]),
        atom('builtin', 'multiply', [v('f'), v('d'), v('r')]),
      ],
      head: [atom('data', 'hasFine', [v('m'), v('f')])],
    },
    {
      // A bigger example that uses every part of the diagram: a chain of things, tests on one value,
      // a test on two values, a chain of calculations, and several facts in THEN.
      id: newId('r'),
      name: 'R3_LongBookLateFee',
      comment: 'Late long book: every 100 pages over 400 add 1 to the daily fine. M01: 8 days x (0.5 + 1.4) = 15.2.',
      enabled: true,
      body: [
        atom('class', 'Member', [v('m')]),
        atom('object', 'hasLoan', [v('m'), v('l')]),
        atom('object', 'loanOf', [v('l'), v('b')]),
        atom('class', 'Book', [v('b')]),
        atom('data', 'hasPages', [v('b'), v('p')]),
        atom('data', 'daysLate', [v('l'), v('d')]),
        atom('data', 'finePerDay', [v('l'), v('r')]),
        atom('builtin', 'greaterThan', [v('p'), lit('400', 'xsd:int')]),
        atom('builtin', 'greaterThan', [v('d'), lit('0', 'xsd:int')]),
        atom('builtin', 'subtract', [v('over'), v('p'), lit('400', 'xsd:int')]),
        atom('builtin', 'divide', [v('extra'), v('over'), lit('100', 'xsd:int')]),
        atom('builtin', 'add', [v('rate'), v('r'), v('extra')]),
        atom('builtin', 'greaterThan', [v('rate'), v('r')]),
        atom('builtin', 'multiply', [v('f'), v('d'), v('rate')]),
      ],
      head: [
        atom('class', 'LongBook', [v('b')]),
        atom('class', 'OverdueLoan', [v('l')]),
        atom('class', 'MemberWithFine', [v('m')]),
        atom('data', 'hasFine', [v('m'), v('f')]),
      ],
    },
  ];
}
