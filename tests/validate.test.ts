import { describe, expect, it } from 'vitest';
import { exampleRules } from '../src/model/ruleOps';
import { SAMPLE_VOCABULARY as V } from '../src/model/sample';
import type { Arg, Atom, Rule } from '../src/model/types';
import { hasErrors, firstError, validateRule } from '../src/model/validate';
import { stripIsolates } from '../src/i18n/code';
import { makeI18n, messageText } from '../src/i18n/i18n';

const EN = makeI18n('en');

const v = (name: string): Arg => ({ kind: 'var', name });
const int = (value: string): Arg => ({ kind: 'lit', value, datatype: 'xsd:int' });
let n = 0;
const at = (kind: Atom['kind'], predicate: string, ...args: Arg[]): Atom => ({ id: `a${n++}`, kind, predicate, args });
const rule = (body: Atom[], head: Atom[], name = 'R1_Test'): Rule => ({ id: name, name, comment: '', enabled: true, body, head });
const codes = (r: Rule, all: Rule[] = [r]): string[] => validateRule(r, all, V).map((m) => m.code);

describe('validation', () => {
  it('example rules are valid', () => {
    const rules = exampleRules();
    for (const r of rules) {
      const msgs = validateRule(r, rules, V);
      expect(hasErrors(msgs)).toBe(false);
      expect(firstError(msgs)).toBeUndefined();
    }
  });

  const ok = rule([at('class', 'Member', v('m'))], [at('class', 'Adult', v('m'))]);

  it('E01: empty or duplicate name', () => {
    expect(codes({ ...ok, name: ' ' })).toContain('E01');
    const other = { ...ok, id: 'other' };
    expect(codes(ok, [ok, other])).toContain('E01');
    expect(codes(ok)).not.toContain('E01');
  });

  it('E02: empty IF or THEN', () => {
    expect(codes(rule([], [at('class', 'Adult', v('m'))]))).toContain('E02');
    expect(codes(rule([at('class', 'Member', v('m'))], []))).toContain('E02');
    expect(codes(ok)).not.toContain('E02');
  });

  it('E03: head variable not bound in body', () => {
    const r = rule([at('class', 'Member', v('m'))], [at('object', 'borrows', v('m'), v('b'))]);
    expect(codes(r)).toContain('E03');
    const fixed = rule([at('class', 'Member', v('m')), at('class', 'Book', v('b'))], [at('object', 'borrows', v('m'), v('b'))]);
    expect(codes(fixed)).not.toContain('E03');
  });

  it('E03: a variable computed by a built-in counts as bound', () => {
    const [, fine] = exampleRules();
    expect(codes(fine)).not.toContain('E03');
  });

  it('E04: unknown class or individual', () => {
    expect(codes(rule([at('class', 'Dragon', v('m'))], [at('class', 'Adult', v('m'))]))).toContain('E04');
    expect(codes(rule([at('object', 'likesGenre', v('m'), { kind: 'ind', name: 'Jazz' })], [at('class', 'Adult', v('m'))]))).toContain('E04');
    expect(codes(ok)).not.toContain('E04');
  });

  it('E05: wrong number of values or empty slot', () => {
    expect(codes(rule([at('builtin', 'greaterThan', v('a'))], [at('class', 'Adult', v('m'))]))).toContain('E05');
    expect(codes(rule([at('class', 'Member', { kind: 'empty' })], [at('class', 'Adult', v('m'))]))).toContain('E05');
  });

  it('E06: object property with a literal value', () => {
    const r = rule([at('object', 'likesGenre', v('m'), { kind: 'lit', value: 'SciFi', datatype: 'xsd:string' })], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('E06');
    const fixed = rule([at('object', 'likesGenre', v('m'), { kind: 'ind', name: 'SciFi' })], [at('class', 'Adult', v('m'))]);
    expect(codes(fixed)).not.toContain('E06');
  });

  it('E07: data property with an individual value', () => {
    const r = rule([at('data', 'hasName', v('m'), { kind: 'ind', name: 'M01' })], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('E07');
  });

  it('E08: built-in in THEN', () => {
    const r = rule([at('data', 'hasAge', v('m'), v('a'))], [at('builtin', 'greaterThan', v('a'), int('18'))]);
    expect(codes(r)).toContain('E08');
  });

  it('E09: built-in input never bound', () => {
    const r = rule([at('class', 'Member', v('m')), at('builtin', 'greaterThan', v('a'), int('18'))], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('E09');
  });

  it('E10: unknown built-in', () => {
    const r = rule([at('class', 'Member', v('m')), at('builtin', 'fly', v('m'))], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('E10');
  });

  it('W01: arithmetic result already bound', () => {
    const r = rule(
      [at('data', 'hasAge', v('m'), v('a')), at('data', 'hasFine', v('m'), v('f')), at('builtin', 'multiply', v('f'), v('a'), int('2'))],
      [at('class', 'Adult', v('m'))],
    );
    expect(codes(r)).toContain('W01');
  });

  it('W02: numeric built-in on a string value', () => {
    const r = rule([at('data', 'hasName', v('m'), v('n')), at('builtin', 'greaterThan', v('n'), int('18'))], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('W02');
  });

  it('W09: ordering comparison on dates (SWRLAPI Drools rejects it)', () => {
    const date: Arg = { kind: 'lit', value: '2026-11-15', datatype: 'xsd:date' };
    const byVar = rule([at('class', 'Loan', v('l')), at('data', 'dueDate', v('l'), v('d')), at('builtin', 'lessThan', v('d'), date)], [at('class', 'OverdueLoan', v('l'))]);
    expect(codes(byVar)).toContain('W09');
    const twoVars = rule(
      [at('data', 'dueDate', v('l'), v('d')), at('data', 'returnDate', v('l'), v('r')), at('builtin', 'greaterThan', v('r'), v('d'))],
      [at('class', 'OverdueLoan', v('l'))],
    );
    expect(codes(twoVars)).toContain('W09');
    const numbers = rule([at('data', 'daysLate', v('l'), v('d')), at('builtin', 'greaterThan', v('d'), int('0'))], [at('class', 'OverdueLoan', v('l'))]);
    expect(codes(numbers)).not.toContain('W09');
  });

  it('W03: literal type differs from the property range', () => {
    const r = rule([at('data', 'hasAge', v('m'), { kind: 'lit', value: '18', datatype: 'xsd:string' })], [at('class', 'Adult', v('m'))]);
    expect(codes(r)).toContain('W03');
    const fixed = rule([at('data', 'hasAge', v('m'), int('18'))], [at('class', 'Adult', v('m'))]);
    expect(codes(fixed)).not.toContain('W03');
  });

  it('W07: built-in uses a value before it is computed', () => {
    const r = rule(
      [at('data', 'daysLate', v('l'), v('d')), at('builtin', 'greaterThan', v('f'), int('1')), at('builtin', 'multiply', v('f'), v('d'), int('2'))],
      [at('class', 'OverdueLoan', v('l'))],
    );
    expect(codes(r)).toContain('W07');
    expect(codes(r)).not.toContain('E09');
  });

  it('errors come before warnings and infos', () => {
    const r = rule([at('class', 'Member', v('m')), at('data', 'hasName', v('m'), v('n'))], [at('object', 'borrows', v('m'), v('b'))]);
    const sev = validateRule(r, [r], V).map((m) => m.severity);
    expect(sev[0]).toBe('error');
    expect(sev.indexOf('info')).toBeGreaterThan(sev.lastIndexOf('error'));
  });
});

describe('I05: built-in written before the atoms that give its values', () => {
  it('explains that the order is fine when multiply comes first', async () => {
    const { exampleRules } = await import('../src/model/ruleOps');
    const { validateRule } = await import('../src/model/validate');
    const { SAMPLE_VOCABULARY } = await import('../src/model/sample');
    const fine = exampleRules()[1];
    const moved = { ...fine, body: [fine.body[5], ...fine.body.slice(0, 5)] };
    const msgs = validateRule(moved, [moved], SAMPLE_VOCABULARY);
    const i05 = msgs.find((m) => m.code === 'I05');
    expect(i05?.severity).toBe('info');
    expect(i05 && stripIsolates(messageText(EN, i05).text)).toBe('Order is fine: ?d and ?r come from daysLate and finePerDay, further down.');
    expect(msgs.some((m) => m.severity === 'error')).toBe(false);
  });

  it('says nothing for the usual order', async () => {
    const { exampleRules } = await import('../src/model/ruleOps');
    const { validateRule } = await import('../src/model/validate');
    const { SAMPLE_VOCABULARY } = await import('../src/model/sample');
    const rules = exampleRules();
    expect(rules.flatMap((r) => validateRule(r, rules, SAMPLE_VOCABULARY)).some((m) => m.code === 'I05')).toBe(false);
  });
});

describe('check texts in every language', () => {
  it('E03 names the variable as an isolated token, in each language', () => {
    const r = rule([at('class', 'Member', v('m'))], [at('object', 'borrows', v('m'), v('b'))]);
    const e03 = validateRule(r, [r], V).find((m) => m.code === 'E03');
    expect(e03).toBeDefined();
    for (const lang of ['en', 'tr', 'fa', 'ar'] as const) {
      const { text, fix } = messageText(makeI18n(lang), e03!);
      expect(text).toContain('\u2066?b\u2069');
      expect(fix.length).toBeGreaterThan(10);
    }
    expect(stripIsolates(messageText(EN, e03!).text)).toBe('?b is in THEN but not in IF.');
  });
});
