import { describe, expect, it } from 'vitest';
import { buildRuleGraph, builtinExpression } from '../src/model/ruleGraph';
import { atomSentence, ruleSentence, words } from '../src/model/ruleSentence';
import { exampleRules } from '../src/model/ruleOps';
import type { Rule } from '../src/model/types';

const [adult, fine] = exampleRules();

describe('rule graph', () => {
  it('adult rule: one entity with two class tags, a value and a comparison', () => {
    const g = buildRuleGraph(adult);
    const m = g.nodes.find((n) => n.id === 'v:m');
    expect(m?.kind).toBe('entity');
    expect(m?.tags.map((t) => `${t.zone}:${t.name}`)).toEqual(['body:Member', 'head:Adult']);
    expect(g.nodes.find((n) => n.id === 'v:a')?.kind).toBe('value');
    const cmp = g.nodes.find((n) => n.kind === 'builtin');
    expect(cmp?.label).toBe('?a ≥ 18');
    expect(g.edges.find((e) => e.label === 'hasAge')).toMatchObject({ from: 'v:m', to: 'v:a', zone: 'body' });
  });

  it('places nodes top to bottom along the edges', () => {
    const g = buildRuleGraph(adult);
    const y = (id: string): number => g.nodes.find((n) => n.id === id)?.y ?? -1;
    const b = g.nodes.find((n) => n.kind === 'builtin')?.id ?? '';
    expect(y('v:m')).toBeLessThan(y('v:a'));
    expect(y('v:a')).toBeLessThan(y(b));
  });

  it('fine rule: the computed value comes from the built-in and goes to THEN', () => {
    const g = buildRuleGraph(fine);
    const mult = g.nodes.find((n) => n.label === '?f = ?d × ?r');
    expect(mult).toBeDefined();
    expect(g.edges.find((e) => e.style === 'result')).toMatchObject({ from: mult?.id, to: 'v:f' });
    expect(g.edges.find((e) => e.label === 'hasFine')).toMatchObject({ from: 'v:m', to: 'v:f', zone: 'head' });
  });

  it('nodes never overlap and stay inside the drawing', () => {
    for (const r of [adult, fine]) {
      const g = buildRuleGraph(r);
      for (const a of g.nodes) {
        expect(a.x + a.w).toBeLessThanOrEqual(g.width);
        expect(a.y + a.h).toBeLessThanOrEqual(g.height);
        for (const b of g.nodes) {
          if (a === b) continue;
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it('survives cycles and empty rules', () => {
    const cyc: Rule = {
      id: 'c', name: 'C', comment: '', enabled: true,
      body: [{ id: 'x', kind: 'object', predicate: 'p', args: [{ kind: 'var', name: 'a' }, { kind: 'var', name: 'b' }] },
        { id: 'y', kind: 'object', predicate: 'p', args: [{ kind: 'var', name: 'b' }, { kind: 'var', name: 'a' }] }],
      head: [],
    };
    expect(buildRuleGraph(cyc).nodes).toHaveLength(2);
    expect(buildRuleGraph({ ...cyc, body: [] }).nodes).toHaveLength(0);
  });
});

describe('sentence', () => {
  it('reads names as words', () => {
    expect(words('hasAge')).toBe('has age');
    expect(words('recommendedFor')).toBe('recommended for');
  });

  it('reads the adult rule', () => {
    const s = ruleSentence(adult);
    expect(s.ifPart).toEqual(['?m is a Member', '?m has age ?a', '?a ≥ 18']);
    expect(s.thenPart).toEqual(['?m is an Adult']);
  });

  it('reads data properties without has', () => {
    expect(atomSentence(fine.body[2])).toBe('?l has days late ?d');
    expect(builtinExpression(fine.body[5])).toBe('?f = ?d × ?r');
  });
});
