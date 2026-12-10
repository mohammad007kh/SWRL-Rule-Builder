import { describe, expect, it } from 'vitest';
import { atomNumber, buildRuleGraph, builtinExpression } from '../src/model/ruleGraph';
import { atomSentence, ruleSentence, words } from '../src/model/ruleSentence';
import { stripIsolates } from '../src/i18n/code';
import { makeI18n, sentenceText } from '../src/i18n/i18n';

const EN = makeI18n('en');
const say = (p: Parameters<typeof sentenceText>[1]): string => stripIsolates(sentenceText(EN, p));
import { exampleRules } from '../src/model/ruleOps';
import type { Rule } from '../src/model/types';

const [adult, fine] = exampleRules();
const v = (name: string) => ({ kind: 'var' as const, name });

describe('rule graph: IF and THEN are separate pictures', () => {
  it('adult rule: IF has Member, hasAge and the test on ?a; THEN only adds Adult', () => {
    const { ifPart, thenPart } = buildRuleGraph(adult);
    const m = ifPart.nodes.find((n) => n.id === 'v:m');
    expect(m?.labels.map((l) => `${l.num}:${l.text}`)).toEqual(['1:Member']);
    const a = ifPart.nodes.find((n) => n.id === 'v:a');
    expect(a?.kind).toBe('value');
    expect(a?.labels.map((l) => `${l.num}:${l.kind}:${l.text}`)).toEqual(['3:test:?a ≥ 18']);
    expect(ifPart.edges).toHaveLength(1);
    expect(ifPart.edges[0]).toMatchObject({ from: 'v:m', to: 'v:a', label: 'hasAge', num: '2' });
    expect(thenPart.nodes.map((n) => n.id)).toEqual(['v:m']);
    expect(thenPart.nodes[0].labels.map((l) => `${l.num}:${l.text}`)).toEqual(['T1:Adult']);
  });

  it('fine rule: the calculation sits on ?f with arrows from ?d and ?r; the THEN picture has hasFine only', () => {
    const { ifPart, thenPart } = buildRuleGraph(fine);
    const f = ifPart.nodes.find((n) => n.id === 'v:f');
    expect(f?.labels.map((l) => `${l.num}:${l.kind}:${l.text}`)).toEqual(['6:calc:= ?d × ?r']);
    const inputs = ifPart.edges.filter((e) => e.style === 'input').map((e) => `${e.from}->${e.to}`);
    expect(inputs.sort()).toEqual(['v:d->v:f', 'v:r->v:f']);
    expect(ifPart.nodes.find((n) => n.id === 'v:d')?.labels.map((l) => l.text)).toEqual(['?d > 0']);
    expect(ifPart.edges.some((e) => e.label === 'hasFine')).toBe(false);
    expect(thenPart.edges).toEqual([expect.objectContaining({ from: 'v:m', to: 'v:f', label: 'hasFine', num: 'T1' })]);
  });

  it('a test on two variables gets its own node, linked to both', () => {
    const r: Rule = {
      id: 'r', name: 'R', comment: '', enabled: true,
      body: [{ id: 'b', kind: 'builtin', predicate: 'lessThan', args: [v('x'), v('y')] }],
      head: [],
    };
    const { ifPart } = buildRuleGraph(r);
    expect(ifPart.nodes.find((n) => n.kind === 'condition')).toMatchObject({ label: '?x < ?y', num: '1' });
    expect(ifPart.edges.filter((e) => e.style === 'input')).toHaveLength(2);
  });

  it('places nodes top to bottom along the arrows', () => {
    const { ifPart } = buildRuleGraph(fine);
    const row = (id: string): number => ifPart.nodes.find((n) => n.id === id)?.row ?? -1;
    expect(row('v:m')).toBeLessThan(row('v:l'));
    expect(row('v:l')).toBeLessThan(row('v:d'));
    expect(row('v:d')).toBeLessThan(row('v:f'));
  });

  it('nodes never overlap and stay inside the drawing', () => {
    for (const r of [adult, fine]) {
      for (const g of Object.values(buildRuleGraph(r))) {
        for (const a of g.nodes) {
          expect(a.x + a.w).toBeLessThanOrEqual(g.width);
          expect(a.y + a.h).toBeLessThanOrEqual(g.height);
          for (const b of g.nodes) {
            if (a === b) continue;
            expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
          }
        }
      }
    }
  });

  it('survives cycles and empty rules', () => {
    const cyc: Rule = {
      id: 'c', name: 'C', comment: '', enabled: true,
      body: [{ id: 'x', kind: 'object', predicate: 'p', args: [v('a'), v('b')] }, { id: 'y', kind: 'object', predicate: 'p', args: [v('b'), v('a')] }],
      head: [],
    };
    expect(buildRuleGraph(cyc).ifPart.nodes).toHaveLength(2);
    expect(buildRuleGraph({ ...cyc, body: [] }).ifPart.nodes).toHaveLength(0);
  });
});

describe('numbers and sentence', () => {
  it('numbers IF cards 1, 2, 3 and THEN cards T1, T2', () => {
    expect([atomNumber('body', 0), atomNumber('body', 2), atomNumber('head', 0)]).toEqual(['1', '3', 'T1']);
  });

  it('reads names as words', () => {
    expect(words('hasAge')).toBe('has age');
    expect(words('recommendedFor')).toBe('recommended for');
  });

  it('reads the adult rule as numbered lines', () => {
    const s = ruleSentence(adult);
    expect(s.ifPart.map((l) => `${l.num}. ${say(l.part)}`)).toEqual(['1. ?m is a Member', '2. ?m has age ?a', '3. test: ?a ≥ 18']);
    expect(s.thenPart.map((l) => `${l.num}. ${say(l.part)}`)).toEqual(['T1. ?m is an Adult']);
  });

  it('says test or calculate for built-ins', () => {
    expect(say(atomSentence(fine.body[2]))).toBe('?l has days late ?d');
    expect(say(atomSentence(fine.body[4]))).toBe('test: ?d > 0');
    expect(say(atomSentence(fine.body[5]))).toBe('calculate ?f = ?d × ?r');
    expect(builtinExpression(fine.body[5])).toBe('?f = ?d × ?r');
  });
});
