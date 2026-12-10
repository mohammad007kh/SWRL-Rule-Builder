import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { code, plain, splitIsolates, stripIsolates } from '../src/i18n/code';
import { CATALOGS, LANGS, makeI18n } from '../src/i18n/i18n';
import { isPlural, type Plural } from '../src/i18n/plural';

/** Key paths of a catalog: objects are walked, plural entries and arrays are leaves. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'function') return [`${path}()${value.length}`];
  if (typeof value !== 'object' || value === null || Array.isArray(value) || isPlural(value)) return [path];
  return Object.entries(value).flatMap(([k, v]) => shape(v, path ? `${path}.${k}` : k));
}

function plurals(value: unknown, path = ''): [string, Plural][] {
  if (isPlural(value)) return [[path, value]];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([k, v]) => plurals(v, `${path}.${k}`));
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(strings);
}

describe('catalogs', () => {
  const en = shape(CATALOGS.en).sort();

  it.each(['tr', 'fa', 'ar'] as const)('%s has the same keys and functions as en', (lang) => {
    expect(shape(CATALOGS[lang]).sort()).toEqual(en);
  });

  it.each(['tr', 'fa', 'ar'] as const)('%s has the same number of help list items as en', (lang) => {
    for (const [k, v] of Object.entries(CATALOGS.en.help)) {
      if (Array.isArray(v)) expect((CATALOGS[lang].help as Record<string, unknown>)[k], k).toHaveLength(v.length);
    }
  });

  it('every plural entry covers every plural category of its language', () => {
    for (const { id } of LANGS) {
      const needed = new Intl.PluralRules(id).resolvedOptions().pluralCategories;
      for (const [path, p] of plurals(CATALOGS[id])) {
        for (const c of needed) expect(p.plural[c], `${id}${path}.${c}`).toBeTruthy();
      }
    }
  });

  it('Arabic plurals have all six forms', () => {
    const cats = new Intl.PluralRules('ar').resolvedOptions().pluralCategories;
    expect([...cats].sort()).toEqual(['few', 'many', 'one', 'other', 'two', 'zero']);
    expect(plurals(CATALOGS.ar).length).toBeGreaterThan(0);
  });

  it('Persian uses Persian letter forms (ی ک), not Arabic ي ك', () => {
    const bad = strings(CATALOGS.fa).filter((s) => /[يك]/.test(s));
    expect(bad).toEqual([]);
    expect(readFileSync('src/i18n/fa.ts', 'utf8')).not.toMatch(/[يك]/);
  });

  it('Arabic uses Arabic letter forms (ي ك), not Persian ی ک', () => {
    expect(readFileSync('src/i18n/ar.ts', 'utf8')).not.toMatch(/[یک]/);
  });

  it('no catalog contains bidi control characters (they are added by code)', () => {
    for (const { id } of LANGS) {
      expect(strings(CATALOGS[id]).filter((s) => /[⁦-⁩‎‏‪-‮]/.test(s)), id).toEqual([]);
    }
  });

  it('backtick marks are balanced in every catalog string', () => {
    for (const { id } of LANGS) {
      const odd = strings(CATALOGS[id]).filter((s) => (s.match(/`/g) ?? []).length % 2 === 1);
      expect(odd, id).toEqual([]);
    }
  });
});

describe('formatting', () => {
  it('uses Western digits and the right plural form', () => {
    const ar = makeI18n('ar');
    expect(ar.num(1234)).toMatch(/^1.?234$/);
    expect(ar.count(ar.t.counts.rules, 2)).toBe(ar.t.counts.rules.plural.two);
    expect(ar.count(ar.t.counts.rules, 11)).toContain('11');
    const en = makeI18n('en');
    expect(en.count(en.t.counts.classes, 1)).toBe('1 class');
    expect(en.count(en.t.counts.classes, 3)).toBe('3 classes');
    expect(makeI18n('fa').num(25)).toBe('25');
  });

  it('isolates tokens and turns backticks into isolates in plain text', () => {
    expect(code('?m')).toBe('⁦?m⁩');
    expect(plain('Load `.owl` **now**')).toBe('Load ⁦.owl⁩ now');
    expect(splitIsolates(`a ${code('?x')} b`)).toEqual([
      { text: 'a ', code: false },
      { text: '?x', code: true },
      { text: ' b', code: false },
    ]);
    expect(stripIsolates(code('x'))).toBe('x');
  });
});

describe('styles', () => {
  it('use logical properties (no physical left/right outside the allow-list)', () => {
    const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // Allowed: the LTR/RTL pairs that are written on purpose (gradients, the selected-row stripe).
    const allowed = [/linear-gradient\(to (right|left)/, /box-shadow: inset -?3px 0 0/];
    const physical = /(margin|padding|border)-(left|right)\b|(^|[\s;{])(left|right)\s*:|text-align\s*:\s*(left|right)|float\s*:\s*(left|right)/;
    const bad = css.split('\n').filter((line) => physical.test(line) && !allowed.some((a) => a.test(line)));
    expect(bad).toEqual([]);
  });
});
