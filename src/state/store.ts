// App state: one reducer, immutable updates, saved in localStorage.

import { addAtom, atomFromItem, cloneRule, emptyRule, exampleRules, findAtom, removeAtom } from '../model/ruleOps';
import { SAMPLE_VOCABULARY } from '../model/sample';
import type { PaletteItem, Rule, Vocabulary, Zone } from '../model/types';

export type Theme = 'system' | 'light' | 'dark';

export interface AppState {
  readonly vocab: Vocabulary;
  readonly rules: readonly Rule[];
  readonly selectedId: string | null;
  readonly activeZone: Zone;
  readonly theme: Theme;
}

export type Action =
  | { type: 'selectRule'; id: string }
  | { type: 'newRule' }
  | { type: 'cloneRule'; id: string }
  | { type: 'deleteRule'; id: string }
  | { type: 'moveRule'; id: string; delta: -1 | 1 }
  | { type: 'updateRule'; rule: Rule }
  /** id: optional id for the new atom, so the caller can find it (scroll to it, undo). */
  | { type: 'addItem'; item: PaletteItem; zone?: Zone; index?: number; id?: string }
  /** Removes an atom from whichever rule holds it (used by Undo). */
  | { type: 'removeAtom'; atomId: string }
  | { type: 'setZone'; zone: Zone }
  | { type: 'setVocab'; vocab: Vocabulary }
  /** A new ontology with its rules (from a file, or the sample). See rulesAfterLoad. */
  | { type: 'loadOntology'; vocab: Vocabulary; rules: readonly Rule[] }
  | { type: 'setTheme'; theme: Theme }
  | { type: 'reset' };

export function initialState(): AppState {
  const rules = exampleRules();
  return { vocab: SAMPLE_VOCABULARY, rules, selectedId: rules[0].id, activeZone: 'body', theme: 'system' };
}

/**
 * Rules after loading an ontology: the file's rules replace the current ones.
 * A file without rules keeps the current rules when they were made for a file too
 * (the student is reloading an updated ontology); otherwise one empty rule, because
 * rules written for the sample would not match the new names.
 */
export function rulesAfterLoad(state: AppState, vocab: Vocabulary, rules: readonly Rule[]): readonly Rule[] {
  if (rules.length > 0) return rules;
  if (state.vocab.source === 'file' && vocab.source === 'file' && state.rules.length > 0) return state.rules;
  return [emptyRule([])];
}

function replaceRule(rules: readonly Rule[], rule: Rule): Rule[] {
  return rules.map((r) => (r.id === rule.id ? rule : r));
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'selectRule':
      return { ...state, selectedId: action.id };
    case 'newRule': {
      const rule = emptyRule(state.rules);
      return { ...state, rules: [...state.rules, rule], selectedId: rule.id, activeZone: 'body' };
    }
    case 'cloneRule': {
      const src = state.rules.find((r) => r.id === action.id);
      if (!src) return state;
      const copy = cloneRule(src, state.rules);
      const at = state.rules.indexOf(src) + 1;
      return { ...state, rules: [...state.rules.slice(0, at), copy, ...state.rules.slice(at)], selectedId: copy.id };
    }
    case 'deleteRule': {
      const at = state.rules.findIndex((r) => r.id === action.id);
      if (at < 0) return state;
      const rules = state.rules.filter((r) => r.id !== action.id);
      const next = rules[Math.min(at, rules.length - 1)];
      return { ...state, rules, selectedId: next ? next.id : null };
    }
    case 'moveRule': {
      const at = state.rules.findIndex((r) => r.id === action.id);
      const to = at + action.delta;
      if (at < 0 || to < 0 || to >= state.rules.length) return state;
      const rules = [...state.rules];
      [rules[at], rules[to]] = [rules[to], rules[at]];
      return { ...state, rules };
    }
    case 'updateRule':
      return { ...state, rules: replaceRule(state.rules, action.rule) };
    case 'addItem': {
      const rule = state.rules.find((r) => r.id === state.selectedId);
      if (!rule) return state;
      const zone = action.zone ?? state.activeZone;
      const atom = atomFromItem(action.item, state.vocab, rule);
      const updated = addAtom(rule, zone, action.id ? { ...atom, id: action.id } : atom, action.index);
      return { ...state, rules: replaceRule(state.rules, updated), activeZone: zone };
    }
    case 'removeAtom': {
      const rule = state.rules.find((r) => findAtom(r, action.atomId));
      return rule ? { ...state, rules: replaceRule(state.rules, removeAtom(rule, action.atomId)) } : state;
    }
    case 'setZone':
      return { ...state, activeZone: action.zone };
    case 'setVocab':
      return { ...state, vocab: action.vocab };
    case 'loadOntology': {
      const rules = rulesAfterLoad(state, action.vocab, action.rules);
      const selectedId = rules.some((r) => r.id === state.selectedId) ? state.selectedId : rules[0].id;
      return { ...state, vocab: action.vocab, rules, selectedId, activeZone: 'body' };
    }
    case 'setTheme':
      return { ...state, theme: action.theme };
    case 'reset':
      return { ...initialState(), theme: state.theme };
  }
}

// ------------------------------------------------------------ persistence

const KEY = 'swrl-rule-builder:v1';

/** Saves in this browser. Returns false when storage is full or blocked (private mode); the app still works. */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isRule(x: unknown): x is Rule {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    typeof x.comment === 'string' &&
    typeof x.enabled === 'boolean' &&
    Array.isArray(x.body) &&
    Array.isArray(x.head) &&
    [...x.body, ...x.head].every((a) => isObj(a) && typeof a.id === 'string' && typeof a.kind === 'string' && Array.isArray(a.args))
  );
}

function isVocab(x: unknown): x is Vocabulary {
  return (
    isObj(x) &&
    typeof x.namespace === 'string' &&
    typeof x.title === 'string' &&
    ['classes', 'objectProps', 'dataProps', 'individuals'].every((k) => Array.isArray(x[k]))
  );
}

/** Load the saved state. Anything that does not look right is replaced by the defaults. */
export function loadState(): AppState {
  const fallback = initialState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const data: unknown = JSON.parse(raw);
    if (!isObj(data) || !Array.isArray(data.rules) || !data.rules.every(isRule)) return fallback;
    const vocab = isVocab(data.vocab) && data.vocab.source === 'file' ? data.vocab : SAMPLE_VOCABULARY;
    const rules = data.rules;
    const selectedId = typeof data.selectedId === 'string' && rules.some((r) => r.id === data.selectedId)
      ? data.selectedId
      : (rules[0]?.id ?? null);
    const theme: Theme = data.theme === 'light' || data.theme === 'dark' ? data.theme : 'system';
    return { vocab, rules, selectedId, activeZone: 'body', theme };
  } catch {
    return fallback;
  }
}

export function clearSaved(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
