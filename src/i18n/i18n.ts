// The active language: its catalog, direction and number/list/plural formatting. No DOM rendering here.

import type { CheckParams, Message } from '../model/validate';
import type { SentencePart } from '../model/ruleSentence';
import { words } from '../model/ruleSentence';
import { type Code, code } from './code';
import { ar } from './ar';
import { en } from './en';
import { fa } from './fa';
import type { Plural } from './plural';
import { tr } from './tr';
import type { Catalog, Iso, Lang } from './types';

export type { Catalog, Lang } from './types';

export interface LangInfo {
  readonly id: Lang;
  /** The language's own name; never translated. */
  readonly name: string;
  readonly dir: 'ltr' | 'rtl';
}

export const LANGS: readonly LangInfo[] = [
  { id: 'en', name: 'English', dir: 'ltr' },
  { id: 'tr', name: 'Türkçe', dir: 'ltr' },
  { id: 'fa', name: 'فارسی', dir: 'rtl' },
  { id: 'ar', name: 'العربية', dir: 'rtl' },
];

export const CATALOGS: Readonly<Record<Lang, Catalog>> = { en, tr, fa, ar };

export const LANG_KEY = 'swrl-rule-builder:lang';

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && LANGS.some((l) => l.id === value);
}

export interface I18n {
  readonly lang: Lang;
  readonly dir: 'ltr' | 'rtl';
  readonly t: Catalog;
  /** A number with Western digits (card numbers must match the diagram and the SWRL text). */
  num(n: number): string;
  /** "3 classes" in the reader's language. */
  count(p: Plural, n: number): string;
  /** Items joined as a list: "a, b and c" (and), or "a, b, c" (unit). */
  list(items: readonly string[], type?: 'conjunction' | 'unit'): string;
}

const LATN = '-u-nu-latn';

export function makeI18n(lang: Lang): I18n {
  const t = CATALOGS[lang];
  const dir = LANGS.find((l) => l.id === lang)?.dir ?? 'ltr';
  const numbers = new Intl.NumberFormat(lang + LATN);
  const rules = new Intl.PluralRules(lang);
  const conj = new Intl.ListFormat(lang, { type: 'conjunction', style: 'long' });
  const unit = new Intl.ListFormat(lang, { type: 'unit', style: 'short' });
  return {
    lang,
    dir,
    t,
    num: (n) => numbers.format(n),
    count: (p, n) => {
      const form = p.plural[rules.select(n)] ?? p.plural.other;
      return form.replace(/#/g, numbers.format(n));
    },
    list: (items, type = 'conjunction') => (type === 'unit' ? unit : conj).format(items),
  };
}

/** Best language for this visitor: ?lang=, then the saved choice, then the browser languages, else English. */
export function detectLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (isLang(q)) return q;
  } catch {
    // No URL (tests): go on.
  }
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    // Storage blocked: go on.
  }
  const wanted = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const l of wanted) {
    const primary = (l ?? '').toLowerCase().split('-')[0];
    if (isLang(primary)) return primary;
  }
  return 'en';
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

/** Sets <html lang dir> and the page title. Also done before the first render by the script in index.html. */
export function applyDocumentLang(i: I18n): void {
  const html = document.documentElement;
  html.lang = i.lang;
  html.dir = i.dir;
  document.title = i.t.app.title;
}

// ------------------------------------------------------------------ model data -> text

function isolate<P extends object>(i: I18n, params: P): Iso<P> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string') out[k] = code(v);
    else if (Array.isArray(v)) out[k] = i.list(v.map((x: string) => code(x)));
    else out[k] = v;
  }
  return out as Iso<P>;
}

type AnyEntry = string | ((p: unknown) => string);

/** The text and the fix of a check result, in the reader's language. */
export function messageText(i: I18n, m: Message): { readonly text: string; readonly fix: string } {
  const entry = i.t.checks[m.key] as unknown as { text: AnyEntry; fix: AnyEntry };
  const p = isolate(i, m.params as CheckParams[typeof m.key]);
  const run = (e: AnyEntry): string => (typeof e === 'string' ? e : e(p));
  return { text: run(entry.text), fix: run(entry.fix) };
}

/** One line of the rule in words. */
export function sentenceText(i: I18n, part: SentencePart): string {
  const s = i.t.sentence;
  switch (part.kind) {
    case 'class':
      return s.class(code(part.x), code(part.cls));
    case 'object':
      return s.object(code(part.x), code(part.p), words(part.p), code(part.y));
    case 'data':
      return s.data(code(part.x), code(part.p), words(part.p), code(part.y));
    case 'same':
      return s.same(code(part.x), code(part.y));
    case 'different':
      return s.different(code(part.x), code(part.y));
    case 'test':
      return s.test(code(part.expr));
    case 'calc':
      return s.calc(code(part.expr));
  }
}

export type { Code };
