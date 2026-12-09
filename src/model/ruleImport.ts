// Reads the SWRL rules stored in an .owl file (OWL/XML DLSafeRule, RDF/XML swrl:Imp)
// and turns them into editable rules. Rules that use something this tool cannot show
// (a class expression instead of a class name, an inverse property, a blank node individual,
// a data range atom, ...) are skipped and counted.

import { Graph, RDF_TYPE, type Term, isBlank, readTriples } from './rdfTriples';
import { newId } from './ruleOps';
import type { Arg, Atom, AtomKind, Datatype, Rule } from './types';
import { XSD } from './types';
import { RDF, RDFS, SWRL, SWRLA, langOf, localName } from './xmlUtil';

export type RawArg =
  | { readonly kind: 'var'; readonly iri: string }
  | { readonly kind: 'ind'; readonly iri: string }
  | { readonly kind: 'lit'; readonly value: string; readonly datatype?: string; readonly lang?: string };

export interface RawAtom {
  readonly kind: AtomKind;
  /** IRI of the class, property or built-in; '' for sameAs / differentFrom. */
  readonly predicate: string;
  readonly args: readonly RawArg[];
}

export interface RawRule {
  readonly label?: string;
  readonly comment?: string;
  readonly enabled?: boolean;
  readonly body: readonly RawAtom[];
  readonly head: readonly RawAtom[];
}

export interface ParsedRules {
  /** Number of rules in the file. */
  readonly found: number;
  /** Rules that could be read (found minus the skipped ones), in file order. */
  readonly rules: readonly RawRule[];
}

class Unsupported extends Error {}

const unsupported = (what: string): never => {
  throw new Unsupported(what);
};

const ENABLED = `${SWRLA}isRuleEnabled`;

function parseBool(text: string | undefined): boolean | undefined {
  const t = text?.trim();
  return t === 'true' || t === '1' ? true : t === 'false' || t === '0' ? false : undefined;
}

// ------------------------------------------------------------------ OWL/XML

const kids = (el: Element): Element[] => Array.from(el.children);

function owlXmlArg(el: Element | undefined, iriOf: (el: Element) => string | undefined): RawArg {
  if (!el) return unsupported('missing argument');
  const iri = iriOf(el);
  switch (el.localName) {
    case 'Variable':
      return iri ? { kind: 'var', iri } : unsupported('variable without IRI');
    case 'NamedIndividual':
      return iri ? { kind: 'ind', iri } : unsupported('individual without IRI');
    case 'Literal':
      return { kind: 'lit', value: el.textContent ?? '', datatype: el.getAttribute('datatypeIRI') ?? undefined, lang: langOf(el) };
    default:
      return unsupported(el.localName);
  }
}

function owlXmlAtom(el: Element, iriOf: (el: Element) => string | undefined): RawAtom {
  const k = kids(el);
  const arg = (x: Element | undefined): RawArg => owlXmlArg(x, iriOf);
  const named = (tag: string): string => (k[0]?.localName === tag ? iriOf(k[0]) : undefined) ?? unsupported(`${el.localName} without ${tag}`);
  switch (el.localName) {
    case 'ClassAtom':
      return { kind: 'class', predicate: named('Class'), args: [arg(k[1])] };
    case 'ObjectPropertyAtom':
      return { kind: 'object', predicate: named('ObjectProperty'), args: [arg(k[1]), arg(k[2])] };
    case 'DataPropertyAtom':
      return { kind: 'data', predicate: named('DataProperty'), args: [arg(k[1]), arg(k[2])] };
    case 'BuiltInAtom':
      return { kind: 'builtin', predicate: iriOf(el) ?? unsupported('built-in without IRI'), args: k.map(arg) };
    case 'SameIndividualAtom':
      return { kind: 'same', predicate: '', args: k.map(arg) };
    case 'DifferentIndividualsAtom':
      return { kind: 'different', predicate: '', args: k.map(arg) };
    default:
      return unsupported(el.localName);
  }
}

function owlXmlRule(el: Element, iriOf: (el: Element) => string | undefined): RawRule {
  let label: string | undefined;
  let comment: string | undefined;
  let enabled: boolean | undefined;
  for (const a of kids(el).filter((x) => x.localName === 'Annotation')) {
    const [prop, value] = kids(a);
    const p = prop ? iriOf(prop) : undefined;
    const text = value?.localName === 'Literal' ? (value.textContent ?? '') : undefined;
    if (p === `${RDFS}label`) label ??= text;
    else if (p === `${RDFS}comment`) comment ??= text;
    else if (p === ENABLED) enabled ??= parseBool(text);
  }
  const part = (tag: string): RawAtom[] => kids(el).filter((x) => x.localName === tag).flatMap((x) => kids(x).map((a) => owlXmlAtom(a, iriOf)));
  return { label, comment, enabled, body: part('Body'), head: part('Head') };
}

/** Rules of an OWL/XML document. iriOf resolves IRI / abbreviatedIRI attributes. */
export function owlXmlRules(root: Element, iriOf: (el: Element) => string | undefined): ParsedRules {
  const ruleEls = kids(root).filter((x) => x.localName === 'DLSafeRule');
  const rules: RawRule[] = [];
  for (const el of ruleEls) {
    try {
      rules.push(owlXmlRule(el, iriOf));
    } catch (e) {
      if (!(e instanceof Unsupported)) throw e;
    }
  }
  return { found: ruleEls.length, rules };
}

// ------------------------------------------------------------------ RDF/XML

const ATOM_KIND: Readonly<Record<string, AtomKind>> = {
  [`${SWRL}ClassAtom`]: 'class',
  [`${SWRL}IndividualPropertyAtom`]: 'object',
  [`${SWRL}DatavaluedPropertyAtom`]: 'data',
  [`${SWRL}BuiltinAtom`]: 'builtin',
  [`${SWRL}SameIndividualAtom`]: 'same',
  [`${SWRL}DifferentIndividualsAtom`]: 'different',
};

function rdfArg(g: Graph, t: Term | undefined): RawArg {
  if (!t) return unsupported('missing argument');
  if (t.t === 'lit') return { kind: 'lit', value: t.v, datatype: t.dt, lang: t.lang };
  if (isBlank(t.v)) return unsupported('blank node argument');
  const isVar = g.hasType(t.v, `${SWRL}Variable`) || /^urn:swrl(:var)?#/.test(t.v);
  return { kind: isVar ? 'var' : 'ind', iri: t.v };
}

function rdfAtom(g: Graph, t: Term): RawAtom {
  if (t.t !== 'node') return unsupported('literal atom');
  const s = t.v;
  const types = g.all(s, RDF_TYPE).flatMap((x) => (x.t === 'node' && ATOM_KIND[x.v] ? [ATOM_KIND[x.v]] : []));
  const kind = types[0] ?? unsupported('unknown atom type');
  const iri = (p: string): string => {
    const o = g.one(s, `${SWRL}${p}`);
    return o?.t === 'node' && !isBlank(o.v) ? o.v : unsupported(`${p} is not a named entity`);
  };
  const two = (): RawArg[] => [rdfArg(g, g.one(s, `${SWRL}argument1`)), rdfArg(g, g.one(s, `${SWRL}argument2`))];
  switch (kind) {
    case 'class':
      return { kind, predicate: iri('classPredicate'), args: [rdfArg(g, g.one(s, `${SWRL}argument1`))] };
    case 'object':
    case 'data':
      return { kind, predicate: iri('propertyPredicate'), args: two() };
    case 'builtin': {
      const list = g.list(g.one(s, `${SWRL}arguments`)) ?? unsupported('broken arguments list');
      return { kind, predicate: iri('builtin'), args: list.map((x) => rdfArg(g, x)) };
    }
    case 'same':
    case 'different':
      return { kind, predicate: '', args: two() };
  }
}

function rdfText(g: Graph, s: string, p: string): string | undefined {
  const o = g.one(s, p);
  return o?.t === 'lit' ? o.v : undefined;
}

function rdfRule(g: Graph, s: string): RawRule {
  const atoms = (p: string): RawAtom[] => {
    const head = g.one(s, `${SWRL}${p}`);
    if (!head) return [];
    const list = g.list(head) ?? unsupported(`broken ${p} list`);
    return list.map((t) => rdfAtom(g, t));
  };
  return {
    label: rdfText(g, s, `${RDFS}label`),
    comment: rdfText(g, s, `${RDFS}comment`),
    enabled: parseBool(rdfText(g, s, ENABLED)),
    body: atoms('body'),
    head: atoms('head'),
  };
}

/** Rules of an RDF/XML document (swrl:Imp resources). */
export function rdfXmlRules(root: Element, docBase: string): ParsedRules {
  const g = new Graph(readTriples(root, docBase));
  const imps = [...new Set(g.triples.filter((t) => t.p === RDF_TYPE && t.o.t === 'node' && t.o.v === `${SWRL}Imp`).map((t) => t.s))];
  const rules: RawRule[] = [];
  for (const s of imps) {
    try {
      rules.push(rdfRule(g, s));
    } catch (e) {
      if (!(e instanceof Unsupported)) throw e;
    }
  }
  return { found: imps.length, rules };
}

// ------------------------------------------------------------------ to the app model

function datatypeOf(arg: Extract<RawArg, { kind: 'lit' }>): Datatype {
  const dt = arg.datatype;
  if (!dt || dt === `${RDF}PlainLiteral` || dt === `${RDF}langString`) return 'xsd:string';
  // Datatypes outside the picker list (xsd:long, ...) keep their name, so the SWRL text stays exact.
  return (dt.startsWith(XSD) ? `xsd:${dt.slice(XSD.length)}` : dt) as Datatype;
}

function toArg(a: RawArg, name: (iri: string) => string): Arg {
  switch (a.kind) {
    case 'var':
      return { kind: 'var', name: localName(a.iri) };
    case 'ind':
      return { kind: 'ind', name: name(a.iri) };
    case 'lit':
      return { kind: 'lit', value: a.value, datatype: datatypeOf(a) };
  }
}

function toAtom(a: RawAtom, name: (iri: string) => string): Atom {
  const predicate = a.kind === 'builtin' ? localName(a.predicate) : a.kind === 'same' || a.kind === 'different' ? '' : name(a.predicate);
  return { id: newId('a'), kind: a.kind, predicate, args: a.args.map((x) => toArg(x, name)) };
}

/** Editable rules. name() gives the short name of an entity IRI. Rule names are made unique. */
export function toRules(raw: readonly RawRule[], name: (iri: string) => string): Rule[] {
  const used = new Set<string>();
  return raw.map((r, i) => {
    const base = r.label?.trim() || `R${i + 1}_Imported`;
    let ruleName = base;
    for (let k = 2; used.has(ruleName); k += 1) ruleName = `${base}_${k}`;
    used.add(ruleName);
    return {
      id: newId('r'),
      name: ruleName,
      comment: r.comment ?? '',
      enabled: r.enabled ?? true,
      body: r.body.map((a) => toAtom(a, name)),
      head: r.head.map((a) => toAtom(a, name)),
    };
  });
}
