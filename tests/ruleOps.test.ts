import { describe, expect, it } from 'vitest';
import {
  addAtom, atomFromItem, cloneRule, duplicateAtom, emptyRule, exampleRules, moveAtom,
  removeAtom, renameVariable, setArg, shiftAtom, varForProperty, variablesOf,
} from '../src/model/ruleOps';
import { SAMPLE_VOCABULARY as V } from '../src/model/sample';

describe('rule operations', () => {
  it('creates atoms with default variables like the slides', () => {
    expect(atomFromItem({ kind: 'class', predicate: 'Member' }, V).args).toEqual([{ kind: 'var', name: 'm' }]);
    // hasAge has domain Person, so the subject variable is ?p and the value is ?a.
    expect(atomFromItem({ kind: 'data', predicate: 'hasAge' }, V).args).toEqual([
      { kind: 'var', name: 'p' },
      { kind: 'var', name: 'a' },
    ]);
    expect(atomFromItem({ kind: 'object', predicate: 'loanOf' }, V).args).toEqual([
      { kind: 'var', name: 'l' },
      { kind: 'var', name: 'i' },
    ]);
    const b = atomFromItem({ kind: 'builtin', predicate: 'multiply' }, V);
    expect(b.args).toHaveLength(3);
    expect(b.args.every((a) => a.kind === 'empty')).toBe(true);
  });

  it('avoids a value variable that equals the subject variable', () => {
    expect(varForProperty('hasAge', 'p')).toBe('a');
    expect(varForProperty('hasAge', 'a')).toBe('ag');
    expect(varForProperty('dueDate', 'l')).toBe('d');
  });

  it('never mutates the original rule', () => {
    const [r] = exampleRules();
    const before = JSON.stringify(r);
    const atom = atomFromItem({ kind: 'class', predicate: 'Book' }, V);
    addAtom(r, 'body', atom, 0);
    removeAtom(r, r.body[0].id);
    moveAtom(r, r.body[0].id, 'head', 0);
    setArg(r, r.body[0].id, 0, { kind: 'var', name: 'z' });
    renameVariable(r, 'm', 'x');
    expect(JSON.stringify(r)).toBe(before);
  });

  it('moves atoms inside a zone and between zones', () => {
    const [r] = exampleRules();
    const [a, b, c] = r.body;
    expect(moveAtom(r, a.id, 'body', 3).body.map((x) => x.id)).toEqual([b.id, c.id, a.id]);
    const moved = moveAtom(r, c.id, 'head', 0);
    expect(moved.body).toHaveLength(2);
    expect(moved.head[0].id).toBe(c.id);
    expect(shiftAtom(r, b.id, -1).body.map((x) => x.id)).toEqual([b.id, a.id, c.id]);
    expect(shiftAtom(r, a.id, -1)).toBe(r);
  });

  it('duplicates with a new id right after the original', () => {
    const [r] = exampleRules();
    const d = duplicateAtom(r, r.body[0].id);
    expect(d.body).toHaveLength(4);
    expect(d.body[1].predicate).toBe(r.body[0].predicate);
    expect(d.body[1].id).not.toBe(r.body[0].id);
  });

  it('lists and renames variables', () => {
    const [, fine] = exampleRules();
    expect(variablesOf(fine)).toEqual(['m', 'l', 'd', 'r', 'f']);
    expect(variablesOf(renameVariable(fine, 'l', 'loan'))).toContain('loan');
  });

  it('new and cloned rules get unique names', () => {
    const rules = exampleRules();
    const e = emptyRule(rules);
    expect(rules.map((r) => r.name)).not.toContain(e.name);
    const c = cloneRule(rules[0], rules);
    expect(c.name).toBe('R1_AdultMember_copy');
    expect(c.body[0].id).not.toBe(rules[0].body[0].id);
  });
});
