import { describe, expect, it } from 'vitest';
import { emptyRule, exampleRules } from '../src/model/ruleOps';
import { SAMPLE_VOCABULARY } from '../src/model/sample';
import type { Rule, Vocabulary } from '../src/model/types';
import { type AppState, initialState, reducer } from '../src/state/store';

const fileVocab: Vocabulary = { ...SAMPLE_VOCABULARY, source: 'file', fileName: 'zoo.owl', title: 'zoo' };
const imported = (name: string): Rule => ({ ...emptyRule([]), name });

describe('loadOntology', () => {
  it('replaces vocabulary and rules with the file rules and selects the first', () => {
    const rules = [imported('A'), imported('B')];
    const s = reducer(initialState(), { type: 'loadOntology', vocab: fileVocab, rules });
    expect(s.vocab).toBe(fileVocab);
    expect(s.rules).toEqual(rules);
    expect(s.selectedId).toBe(rules[0].id);
  });

  it('a file without rules after the sample gives one empty rule', () => {
    const s = reducer(initialState(), { type: 'loadOntology', vocab: fileVocab, rules: [] });
    expect(s.rules).toHaveLength(1);
    expect(s.rules[0]).toMatchObject({ body: [], head: [] });
    expect(s.selectedId).toBe(s.rules[0].id);
  });

  it('reloading a file without rules keeps the rules made for the previous file', () => {
    const mine = [imported('Mine')];
    const before: AppState = { ...initialState(), vocab: fileVocab, rules: mine, selectedId: mine[0].id };
    const s = reducer(before, { type: 'loadOntology', vocab: { ...fileVocab, fileName: 'zoo2.owl' }, rules: [] });
    expect(s.rules).toBe(mine);
    expect(s.selectedId).toBe(mine[0].id);
  });

  it('Use sample restores the sample vocabulary and the sample rules', () => {
    const loaded = reducer(initialState(), { type: 'loadOntology', vocab: fileVocab, rules: [imported('A')] });
    const s = reducer(loaded, { type: 'loadOntology', vocab: SAMPLE_VOCABULARY, rules: exampleRules() });
    expect(s.vocab).toBe(SAMPLE_VOCABULARY);
    expect(s.rules.map((r) => r.name)).toEqual(exampleRules().map((r) => r.name));
  });

  it('setVocab still only changes the vocabulary', () => {
    const start = initialState();
    const s = reducer(start, { type: 'setVocab', vocab: fileVocab });
    expect(s.rules).toBe(start.rules);
  });
});

describe('addItem with an id, and removeAtom (Undo)', () => {
  it('uses the given id for the new atom, then removes exactly that atom', () => {
    const s0 = initialState();
    const rule = s0.rules[0];
    const s1 = reducer(s0, { type: 'addItem', item: { kind: 'class', predicate: 'Adult' }, zone: 'head', id: 'a-test' });
    const added = s1.rules[0].head.find((a) => a.id === 'a-test');
    expect(added?.predicate).toBe('Adult');
    expect(s1.activeZone).toBe('head');
    const s2 = reducer(s1, { type: 'removeAtom', atomId: 'a-test' });
    expect(s2.rules[0].head).toEqual(rule.head);
    expect(s2.rules[0].body).toEqual(rule.body);
  });

  it('removeAtom with an unknown id changes nothing', () => {
    const s0 = initialState();
    expect(reducer(s0, { type: 'removeAtom', atomId: 'nope' })).toBe(s0);
  });
});
