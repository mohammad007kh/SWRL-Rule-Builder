// Rule -> numbered lines in words (as data), to read what the rule says.
// The numbers match the cards and the diagram. They are labels, not steps.

import { atomNumber, builtinExpression, isCalculation } from './ruleGraph';
import { argText } from './swrlText';
import type { Arg, Atom, Rule } from './types';

/** hasAge -> "has age", dueDate -> "due date", recommendedFor -> "recommended for". */
export function words(name: string): string {
  return name
    .replace(/^.*[:#]/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
}

function term(arg: Arg | undefined): string {
  if (!arg || arg.kind === 'empty') return '___';
  if (arg.kind === 'lit') return arg.datatype === 'xsd:string' ? `"${arg.value}"` : arg.value;
  return argText(arg);
}

/** One line of the rule in words, as data. The words come from the language catalog (src/i18n). */
export type SentencePart =
  | { readonly kind: 'class'; readonly x: string; readonly cls: string }
  | { readonly kind: 'object' | 'data'; readonly x: string; readonly p: string; readonly y: string }
  | { readonly kind: 'same' | 'different'; readonly x: string; readonly y: string }
  | { readonly kind: 'test' | 'calc'; readonly expr: string };

export function atomSentence(atom: Atom): SentencePart {
  const [x, y] = atom.args;
  switch (atom.kind) {
    case 'class':
      return { kind: 'class', x: term(x), cls: atom.predicate };
    case 'object':
    case 'data':
      return { kind: atom.kind, x: term(x), p: atom.predicate, y: term(y) };
    case 'same':
    case 'different':
      return { kind: atom.kind, x: term(x), y: term(y) };
    case 'builtin':
      return isCalculation(atom) ? { kind: 'calc', expr: builtinExpression(atom) } : { kind: 'test', expr: builtinExpression(atom) };
  }
}

export interface SentenceLine {
  readonly num: string;
  readonly part: SentencePart;
  readonly atomId: string;
}

export function ruleSentence(rule: Rule): { readonly ifPart: SentenceLine[]; readonly thenPart: SentenceLine[] } {
  const lines = (atoms: readonly Atom[], zone: 'body' | 'head'): SentenceLine[] =>
    atoms.map((a, i) => ({ num: atomNumber(zone, i), part: atomSentence(a), atomId: a.id }));
  return { ifPart: lines(rule.body, 'body'), thenPart: lines(rule.head, 'head') };
}
