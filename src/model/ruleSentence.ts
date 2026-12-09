// Rule -> a plain English sentence, to read what the rule says.

import { builtinExpression } from './ruleGraph';
import { argText } from './swrlText';
import type { Arg, Atom, Rule } from './types';

/** hasAge -> "age", dueDate -> "due date", recommendedFor -> "recommended for". */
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
    case 'object': {
      const w = words(atom.predicate);
      return `${term(x)} ${w} ${term(y)}`;
    }
    case 'data': {
      const w = words(atom.predicate);
      return w.startsWith('has ') || w.startsWith('is ') ? `${term(x)} ${w} ${term(y)}` : `${term(x)} has ${w} ${term(y)}`;
    }
    case 'same':
      return `${term(x)} is the same as ${term(y)}`;
    case 'different':
      return `${term(x)} is different from ${term(y)}`;
    case 'builtin':
      return builtinExpression(atom);
  }
}

export function ruleSentence(rule: Rule): { readonly ifPart: string[]; readonly thenPart: string[] } {
  return { ifPart: rule.body.map(atomSentence), thenPart: rule.head.map(atomSentence) };
}
