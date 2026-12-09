// Rule checks. Each message says what is wrong, why, and how to fix it.

import { findBuiltin } from './builtins';
import { argText } from './swrlText';
import type { Arg, Atom, Rule, Vocabulary } from './types';

export type Severity = 'error' | 'warning' | 'info';

export interface Message {
  readonly code: string;
  readonly severity: Severity;
  readonly text: string;
  readonly fix: string;
  readonly atomId?: string;
  /** Slug of the matching entry in the course dictionary. */
  readonly slug?: string;
}

export const DICTIONARY_BASE = 'https://mohammad007kh.github.io/semantic-web-dictionary/term/';

const NUMERIC = new Set(['xsd:int', 'xsd:integer', 'xsd:double', 'xsd:decimal', 'xsd:float', 'xsd:long', 'xsd:short']);

const msg = (
  code: string,
  severity: Severity,
  text: string,
  fix: string,
  slug?: string,
  atomId?: string,
): Message => ({ code, severity, text, fix, slug, atomId });

function label(atom: Atom): string {
  if (atom.kind === 'builtin') return `swrlb:${atom.predicate}`;
  if (atom.kind === 'same') return 'sameAs';
  if (atom.kind === 'different') return 'differentFrom';
  return atom.predicate;
}

function checkName(rule: Rule, all: readonly Rule[]): Message[] {
  const name = rule.name.trim();
  if (!name) {
    return [msg('E01', 'error', 'The rule has no name.', 'Give it a short name like R1_AdultMember. The name tells you which rule made a result.', 'swrltab')];
  }
  if (all.some((r) => r.id !== rule.id && r.name.trim() === name)) {
    return [msg('E01', 'error', `Another rule is also called "${name}".`, 'Rule names must be unique. Change one of them.', 'swrltab')];
  }
  if (/\s/.test(name)) {
    return [msg('W08', 'warning', 'The rule name has spaces.', 'Use _ instead of spaces, for example R1_AdultMember.', 'swrltab')];
  }
  return [];
}

function checkEmpty(rule: Rule): Message[] {
  const out: Message[] = [];
  if (rule.body.length === 0) out.push(msg('E02', 'error', 'The IF part is empty.', 'Drag at least one atom into IF.', 'atom'));
  if (rule.head.length === 0) out.push(msg('E02', 'error', 'The THEN part is empty.', 'Drag at least one atom into THEN.', 'atom'));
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
    out.push(msg('E04', 'error', `"${atom.predicate}" is not in the loaded ontology.`, 'Pick a name from the palette, or add it to your ontology in Protégé first.', 'declaration', atom.id));
  }
  if (atom.kind === 'builtin' && !findBuiltin(atom.predicate)) {
    out.push(msg('E10', 'error', `swrlb:${atom.predicate} is not a built-in this tool knows.`, 'It may still work in Protégé. Check the name.', 'built-in', atom.id));
  }
  if (atom.kind === 'builtin' && inHead) {
    out.push(msg('E08', 'error', `${name} is in THEN.`, 'Built-ins only test or compute values. Move it to IF.', 'built-in', atom.id));
  }
  const [min, max] = expectedArity(atom);
  if (atom.args.length < min || atom.args.length > max) {
    const want = min === max ? `${min}` : max === Infinity ? `${min} or more` : `${min} to ${max}`;
    out.push(msg('E05', 'error', `${name} needs ${want} values, it has ${atom.args.length}.`, 'Add or remove a slot.', 'atom', atom.id));
  }
  atom.args.forEach((arg, i) => out.push(...checkArg(atom, arg, i, vocab)));
  return out;
}

function checkArg(atom: Atom, arg: Arg, i: number, vocab: Vocabulary): Message[] {
  const name = label(atom);
  if (arg.kind === 'empty') {
    return [msg('E05', 'error', `${name} has an empty slot (${i + 1}).`, 'Click the slot and choose a variable, an individual or a value.', 'atom', atom.id)];
  }
  if (arg.kind === 'ind' && !vocab.individuals.some((x) => x.name === arg.name)) {
    return [msg('E04', 'error', `Individual "${arg.name}" is not in the loaded ontology.`, 'Pick an individual from the list.', 'declaration', atom.id)];
  }
  const individualSlot = atom.kind === 'class' || atom.kind === 'object' || atom.kind === 'same' || atom.kind === 'different' || (atom.kind === 'data' && i === 0);
  if (individualSlot && arg.kind === 'lit') {
    const fix = atom.kind === 'object'
      ? `${name} is an object property (OTP): its value is an individual, not text. Choose an individual or a variable.`
      : 'This slot needs an individual or a variable, not a value.';
    return [msg('E06', 'error', `${name}: ${argText(arg)} is a value, but this slot needs an individual.`, fix, 'object-vs-data-property-atom', atom.id)];
  }
  const valueSlot = atom.kind === 'builtin' || (atom.kind === 'data' && i === 1);
  if (valueSlot && arg.kind === 'ind') {
    const fix = atom.kind === 'data'
      ? `${name} is a data property (DTP): its value is a literal like "text" or 18. Choose a value or a variable.`
      : 'Built-ins work on values (numbers, text, dates), not on individuals.';
    return [msg('E07', 'error', `${name}: ${arg.name} is an individual, but this slot needs a value.`, fix, 'object-vs-data-property-atom', atom.id)];
  }
  if (atom.kind === 'data' && i === 1 && arg.kind === 'lit') {
    const range = vocab.dataProps.find((p) => p.name === atom.predicate)?.range;
    if (range && range !== arg.datatype && range !== 'rdfs:Literal') {
      return [msg('W03', 'warning', `${name} holds ${range}, but the value is ${arg.datatype}.`, `A ${arg.datatype} value never matches a ${range} value. Change the type to ${range}.`, 'typed-literal-datatype', atom.id)];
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
    const vars = later.map((l) => `?${l.n}`).join(' and ');
    const by = [...new Set(later.map((l) => l.by))].join(' and ');
    out.push(msg('I05', 'info', `Order is fine: ${vars} come${later.length === 1 ? 's' : ''} from ${by}, further down.`, 'SWRL checks all IF conditions together, so a built-in may be written before the atoms that give its values. Protégé also runs built-ins after the other atoms. Many people still write built-ins last, because it is easier to read.', 'result-first-convention', b.id));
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
          out.push(msg('W01', 'warning', `swrlb:${b.predicate}: ?${arg.name} already has a value, so this only checks ?${arg.name} = result, it does not compute.`, `The first value is the result. Is the order right? swrlb:${b.predicate}(?result, ?x, ?y).`, 'result-first-convention', b.id));
        }
        return;
      }
      if (bound.has(arg.name)) return;
      const later = boundBy.get(arg.name);
      if (later !== undefined && later > idx) {
        out.push(msg('W07', 'warning', `swrlb:${b.predicate} uses ?${arg.name} before swrlb:${builtins[later].predicate} computes it.`, `Move swrlb:${builtins[later].predicate} above swrlb:${b.predicate}. SWRLAPI (Protégé) runs built-ins from top to bottom, after all other atoms. In pure SWRL the order would not matter.`, 'result-first-convention', b.id));
      } else {
        out.push(msg('E09', 'error', `swrlb:${b.predicate}: ?${arg.name} never gets a value.`, `Bind ?${arg.name} with an atom in IF, for example a data property atom. Only the first value of an arithmetic built-in is computed.`, 'result-first-convention', b.id));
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
      out.push(msg('E03', 'error', `?${a.name} is in THEN but not in IF.`, `SWRL cannot create new individuals or values. Use ?${a.name} in an IF atom too.`, 'safe-rule', atom.id));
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
        out.push(msg('W02', 'warning', `swrlb:${b.predicate} uses ?${a.name}, which is text (xsd:string).`, 'Text is never a number, so the rule silently returns nothing. Store the value as a number (for example xsd:int).', 'silent-literal-type-failure', b.id));
      }
    }
  }
  // SWRLAPI's Drools engine cannot order dates: the built-in throws and the run stops
  // (verified with SWRLAPI 2.0.11, see docs/VERIFICATION.md).
  for (const b of builtins) {
    if (!ORDERING.has(b.predicate)) continue;
    const dated = b.args.some((x) => (x.kind === 'lit' && DATES.has(x.datatype)) || (x.kind === 'var' && DATES.has(types.get(x.name) ?? '')));
    if (dated) {
      out.push(msg('W09', 'warning', `swrlb:${b.predicate} compares dates.`, 'The SWRLAPI Drools engine only compares numbers and text, so running this rule stops with an error. Compare a number instead, for example days late.', 'silent-literal-type-failure', b.id));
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
  return [msg('I04', 'info', `Used only once: ${once.join(', ')}.`, 'That is fine if you only need the value to exist. If it should link two atoms, check the spelling.', 'variable')];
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

/** The one-line status, like the bottom line of the Protégé rule editor. */
export function statusLine(messages: readonly Message[]): string {
  const first = messages.find((m) => m.severity === 'error');
  return first ? first.text : 'Rule is valid';
}
