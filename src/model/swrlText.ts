// Rule -> SWRL text in the syntax of the Protégé SWRLTab editor.

import type { Arg, Atom, Rule } from './types';

export const EMPTY_SLOT_TEXT = '___';

function escapeString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Literals are always written with their datatype (for example "18"^^xsd:int), except
 * xsd:string ("text") and xsd:boolean (true). This is never ambiguous: Protégé reads
 * exactly the type the student chose.
 */
export function literalText(value: string, datatype: string): string {
  if (datatype === 'xsd:string') return `"${escapeString(value)}"`;
  if (datatype === 'xsd:boolean' && (value === 'true' || value === 'false')) return value;
  return `"${escapeString(value)}"^^${datatype}`;
}

export function argText(arg: Arg): string {
  switch (arg.kind) {
    case 'empty':
      return EMPTY_SLOT_TEXT;
    case 'var':
      return `?${arg.name}`;
    case 'ind':
      return arg.name;
    case 'lit':
      return literalText(arg.value, arg.datatype);
  }
}

export function predicateText(atom: Atom): string {
  switch (atom.kind) {
    case 'builtin':
      return `swrlb:${atom.predicate}`;
    case 'same':
      return 'sameAs';
    case 'different':
      return 'differentFrom';
    default:
      return atom.predicate;
  }
}

export function atomText(atom: Atom): string {
  return `${predicateText(atom)}(${atom.args.map(argText).join(', ')})`;
}

export function ruleText(rule: Rule): string {
  const body = rule.body.map(atomText).join(' ^ ');
  const head = rule.head.map(atomText).join(' ^ ');
  return `${body} -> ${head}`;
}
