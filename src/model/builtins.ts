// The swrlb: built-ins offered in the palette.
// "resultFirst" built-ins follow the SWRL convention: the FIRST argument is the result.
// If it is unbound, the built-in computes it; if it is bound, the built-in only checks it.

export type BuiltinGroup = 'Comparison' | 'Arithmetic' | 'String' | 'Date';

export interface BuiltinDef {
  readonly name: string;
  readonly group: BuiltinGroup;
  readonly minArgs: number;
  readonly maxArgs: number; // Infinity for "one or more"
  readonly resultFirst: boolean;
  /** Short role names, one per argument (the last one repeats for variadic built-ins). */
  readonly roles: readonly string[];
  readonly help: string;
  readonly example: string;
}

const cmp = (name: string, op: string): BuiltinDef => ({
  name,
  group: 'Comparison',
  minArgs: 2,
  maxArgs: 2,
  resultFirst: false,
  roles: ['x', 'y'],
  help: `True when x ${op} y. Both values must be bound.`,
  example: `swrlb:${name}(?a, 18)`,
});

const math = (
  name: string,
  roles: readonly string[],
  help: string,
  example: string,
  maxArgs = roles.length,
): BuiltinDef => ({
  name,
  group: 'Arithmetic',
  minArgs: roles.length,
  maxArgs,
  resultFirst: true,
  roles,
  help,
  example,
});

const str = (
  name: string,
  roles: readonly string[],
  resultFirst: boolean,
  help: string,
  example: string,
  maxArgs = roles.length,
): BuiltinDef => ({
  name,
  group: 'String',
  minArgs: roles.length,
  maxArgs,
  resultFirst,
  roles,
  help,
  example,
});

export const BUILTINS: readonly BuiltinDef[] = [
  cmp('equal', '='),
  cmp('notEqual', '≠'),
  cmp('lessThan', '<'),
  cmp('lessThanOrEqual', '≤'),
  cmp('greaterThan', '>'),
  cmp('greaterThanOrEqual', '≥'),

  math('add', ['result', 'x', 'y'], 'result = x + y (+ more values).', 'swrlb:add(?total, ?a, ?b)', Infinity),
  math('subtract', ['result', 'x', 'y'], 'result = x − y.', 'swrlb:subtract(?left, ?stock, ?sold)'),
  math('multiply', ['result', 'x', 'y'], 'result = x × y (× more values).', 'swrlb:multiply(?fine, ?days, ?rate)', Infinity),
  math('divide', ['result', 'x', 'y'], 'result = x ÷ y.', 'swrlb:divide(?avg, ?pages, ?days)'),
  math('integerDivide', ['result', 'x', 'y'], 'result = x ÷ y, without the decimal part.', 'swrlb:integerDivide(?weeks, ?days, 7)'),
  math('mod', ['result', 'x', 'y'], 'result = remainder of x ÷ y.', 'swrlb:mod(?r, ?n, 2)'),
  math('pow', ['result', 'x', 'y'], 'result = x to the power y.', 'swrlb:pow(?sq, ?x, 2)'),
  math('unaryMinus', ['result', 'x'], 'result = −x.', 'swrlb:unaryMinus(?neg, ?x)'),
  math('abs', ['result', 'x'], 'result = absolute value of x.', 'swrlb:abs(?d, ?x)'),
  math('round', ['result', 'x'], 'result = x rounded to the nearest whole number.', 'swrlb:round(?r, ?x)'),
  math('ceiling', ['result', 'x'], 'result = smallest whole number ≥ x.', 'swrlb:ceiling(?r, ?x)'),
  math('floor', ['result', 'x'], 'result = largest whole number ≤ x.', 'swrlb:floor(?r, ?x)'),

  str('stringConcat', ['result', 's1', 's2'], true, 'result = s1 + s2 (+ more strings).', 'swrlb:stringConcat(?msg, "Due: ", ?t)', Infinity),
  str('stringLength', ['result', 's'], true, 'result = number of characters in s.', 'swrlb:stringLength(?n, ?title)'),
  str('upperCase', ['result', 's'], true, 'result = s in capital letters.', 'swrlb:upperCase(?u, ?name)'),
  str('lowerCase', ['result', 's'], true, 'result = s in small letters.', 'swrlb:lowerCase(?l, ?name)'),
  { ...str('substring', ['result', 's', 'start', 'length'], true, 'result = part of s from position start (the first character is 1). The length is optional.', 'swrlb:substring(?code, ?id, 1, 3)'), minArgs: 3 },
  str('stringEqualIgnoreCase', ['s1', 's2'], false, 'True when s1 and s2 are equal, ignoring capital letters.', 'swrlb:stringEqualIgnoreCase(?a, ?b)'),
  str('contains', ['s', 'part'], false, 'True when s contains part.', 'swrlb:contains(?title, "History")'),
  str('containsIgnoreCase', ['s', 'part'], false, 'Like contains, ignoring capital letters.', 'swrlb:containsIgnoreCase(?title, "history")'),
  str('startsWith', ['s', 'prefix'], false, 'True when s starts with prefix.', 'swrlb:startsWith(?id, "B")'),
  str('endsWith', ['s', 'suffix'], false, 'True when s ends with suffix.', 'swrlb:endsWith(?email, ".edu")'),
  { ...str('matches', ['s', 'regex', 'flags'], false, 'True when s matches the regular expression. Flags (for example "i") are optional.', 'swrlb:matches(?id, "^B[0-9]+$")'), minArgs: 2 },

  {
    name: 'subtractDates',
    group: 'Date',
    minArgs: 3,
    maxArgs: 3,
    resultFirst: true,
    roles: ['result', 'date1', 'date2'],
    help: 'result = date1 − date2, as a duration.',
    example: 'swrlb:subtractDates(?late, ?returned, ?due)',
  },
  {
    name: 'date',
    group: 'Date',
    minArgs: 4,
    maxArgs: 5,
    resultFirst: true,
    roles: ['date', 'year', 'month', 'day', 'timezone'],
    help: 'Builds a date from year, month and day, or splits a date into them.',
    example: 'swrlb:date(?d, 2026, 12, 31)',
  },
];

const byName = new Map(BUILTINS.map((b) => [b.name, b]));

export function findBuiltin(name: string): BuiltinDef | undefined {
  return byName.get(name);
}

/** Number of argument slots a new built-in card starts with. */
export function initialArity(def: BuiltinDef): number {
  return def.minArgs;
}

/** Role label for argument i of a built-in. */
export function roleOf(def: BuiltinDef, i: number): string {
  return def.roles[Math.min(i, def.roles.length - 1)] ?? `arg${i + 1}`;
}
