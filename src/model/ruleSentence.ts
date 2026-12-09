// Rule -> numbered plain English lines, to read what the rule says.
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

const article = (noun: string): string => (/^[aeiou]/i.test(noun) ? 'an' : 'a');

export function atomSentence(atom: Atom): string {
  const [x, y] = atom.args;
  switch (atom.kind) {
    case 'class':
      return `${term(x)} is ${article(atom.predicate)} ${atom.predicate}`;
    case 'object':
      return `${term(x)} ${words(atom.predicate)} ${term(y)}`;
    case 'data': {
      const w = words(atom.predicate);
      return w.startsWith('has ') || w.startsWith('is ') ? `${term(x)} ${w} ${term(y)}` : `${term(x)} has ${w} ${term(y)}`;
    }
    case 'same':
      return `${term(x)} is the same as ${term(y)}`;
    case 'different':
      return `${term(x)} is different from ${term(y)}`;
    case 'builtin':
      return isCalculation(atom) ? `calculate ${builtinExpression(atom)}` : `test: ${builtinExpression(atom)}`;
  }
}

export interface SentenceLine {
  readonly num: string;
  readonly text: string;
  readonly atomId: string;
}

export function ruleSentence(rule: Rule): { readonly ifPart: SentenceLine[]; readonly thenPart: SentenceLine[] } {
  const lines = (atoms: readonly Atom[], zone: 'body' | 'head'): SentenceLine[] =>
    atoms.map((a, i) => ({ num: atomNumber(zone, i), text: atomSentence(a), atomId: a.id }));
  return { ifPart: lines(rule.body, 'body'), thenPart: lines(rule.head, 'head') };
}
