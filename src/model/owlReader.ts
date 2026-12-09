// Reads the names (classes, properties, individuals) from an .owl file in the browser.
// Supports the two XML formats Protégé saves: RDF/XML and OWL/XML.
// Only the names and simple facts are read; this is not a reasoner.

import type { DataProp, Individual, ObjectProp, OntClass, Vocabulary } from './types';
import { XSD } from './types';

const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
const OWL = 'http://www.w3.org/2002/07/owl#';
const SWRL = 'http://www.w3.org/2003/11/swrl#';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

export type ReadResult =
  | { readonly ok: true; readonly vocab: Vocabulary }
  | { readonly ok: false; readonly error: string };

/** Replace internal DTD entities (&xsd; etc.), which Protégé writes in RDF/XML. */
export function expandEntities(text: string): string {
  const entities = new Map<string, string>();
  const re = /<!ENTITY\s+([\w.-]+)\s+(["'])(.*?)\2\s*>/g;
  for (let m = re.exec(text); m; m = re.exec(text)) entities.set(m[1], m[3]);
  const noDoctype = text.replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/, '');
  if (entities.size === 0) return noDoctype;
  return noDoctype.replace(/&([\w.-]+);/g, (all, name: string) => entities.get(name) ?? all);
}

/** Resolve a possibly relative IRI against a base. Enough for "#Name" and "Name" forms. */
export function resolveIri(ref: string, base: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return ref;
  const cleanBase = base.replace(/#.*$/, '');
  if (ref.startsWith('#')) return cleanBase + ref;
  if (ref === '') return cleanBase;
  try {
    return new URL(ref, cleanBase).toString();
  } catch {
    return cleanBase + ref;
  }
}

/** Default namespace for short names: the ontology IRI followed by # (unless it ends with / or #). */
export function namespaceOf(ontologyIri: string): string {
  return /[#/]$/.test(ontologyIri) ? ontologyIri : `${ontologyIri}#`;
}

interface Node {
  types: Set<string>;
  parents: Set<string>;
  domain?: string;
  range?: string;
  label?: string;
  comment?: string;
  literalTypes: Set<string>; // datatypes of literal values (for data properties)
}

/** Collects facts per IRI, then turns them into a Vocabulary. */
class Collector {
  readonly nodes = new Map<string, Node>();
  rules = 0;

  node(iri: string): Node {
    let n = this.nodes.get(iri);
    if (!n) {
      n = { types: new Set(), parents: new Set(), literalTypes: new Set() };
      this.nodes.set(iri, n);
    }
    return n;
  }
}

function shortName(iri: string, ns: string, prefixes: Readonly<Record<string, string>>): string {
  if (iri.startsWith(ns) && iri.length > ns.length) return iri.slice(ns.length);
  for (const [p, base] of Object.entries(prefixes)) {
    if (p && iri.startsWith(base) && iri.length > base.length) return `${p}:${iri.slice(base.length)}`;
  }
  return `<${iri}>`;
}

function datatypeName(iri: string | undefined): string | undefined {
  if (!iri) return undefined;
  if (iri.startsWith(XSD)) return `xsd:${iri.slice(XSD.length)}`;
  if (iri === `${RDFS}Literal`) return 'rdfs:Literal';
  if (iri === `${RDF}PlainLiteral`) return 'xsd:string';
  return iri;
}

const BUILTIN_TYPES = new Set([
  `${OWL}Class`, `${OWL}ObjectProperty`, `${OWL}DatatypeProperty`, `${OWL}AnnotationProperty`,
  `${OWL}NamedIndividual`, `${OWL}Ontology`, `${OWL}Restriction`, `${RDFS}Datatype`, `${RDFS}Class`,
  `${OWL}FunctionalProperty`, `${OWL}InverseFunctionalProperty`, `${OWL}TransitiveProperty`,
  `${OWL}SymmetricProperty`, `${OWL}AsymmetricProperty`, `${OWL}ReflexiveProperty`,
  `${OWL}IrreflexiveProperty`, `${OWL}AllDifferent`, `${OWL}AxiomAnnotation`, `${OWL}Axiom`,
  `${RDF}Property`, `${RDF}List`,
]);

/** The namespace most entity IRIs use, so that short names are as short as possible. */
function pickNamespace(c: Collector, candidates: readonly string[]): string {
  const score = (ns: string): number => [...c.nodes.keys()].filter((i) => i.startsWith(ns) && i.length > ns.length).length;
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}

function build(
  c: Collector,
  ontologyIri: string,
  prefixes: Record<string, string>,
  extra: Pick<Vocabulary, 'fileName' | 'format'>,
): Vocabulary {
  const candidates = [namespaceOf(ontologyIri), prefixes[''], ...Object.values(prefixes)].filter(
    (x): x is string => !!x && /[#/]$/.test(x) && !x.startsWith('http://www.w3.org/'),
  );
  const ns = candidates.length > 0 ? pickNamespace(c, candidates) : namespaceOf(ontologyIri);
  const allPrefixes = { ...prefixes, '': ns };
  const name = (iri: string): string => shortName(iri, ns, allPrefixes);
  const has = (n: Node, t: string): boolean => n.types.has(t);
  const classIris = new Set([...c.nodes].filter(([, n]) => has(n, `${OWL}Class`)).map(([i]) => i));
  const byName = <T extends { name: string }>(a: T, b: T): number => a.name.localeCompare(b.name);

  const classes: OntClass[] = [];
  const objectProps: ObjectProp[] = [];
  const dataProps: DataProp[] = [];
  const individuals: Individual[] = [];
  for (const [iri, n] of c.nodes) {
    if (iri.startsWith(SWRL) || iri.startsWith('urn:swrl') || has(n, `${SWRL}Variable`)) continue;
    const base = { iri, name: name(iri), label: n.label, comment: n.comment };
    if (has(n, `${OWL}Class`)) {
      if (iri === `${OWL}Thing` || iri === `${OWL}Nothing`) continue;
      classes.push({ ...base, parents: [...n.parents].filter((p) => classIris.has(p)).map(name) });
    } else if (has(n, `${OWL}ObjectProperty`)) {
      objectProps.push({ ...base, domain: n.domain && name(n.domain), range: n.range && name(n.range) });
    } else if (has(n, `${OWL}DatatypeProperty`)) {
      const declared = datatypeName(n.range);
      const guessed = declared ? undefined : [...n.literalTypes][0];
      dataProps.push({ ...base, domain: n.domain && name(n.domain), range: declared ?? guessed, rangeGuessed: !declared && !!guessed });
    } else {
      const classTypes = [...n.types].filter((t) => !BUILTIN_TYPES.has(t) && !t.startsWith(SWRL));
      if (has(n, `${OWL}NamedIndividual`) || classTypes.length > 0) {
        individuals.push({ ...base, types: classTypes.map(name) });
      }
    }
  }
  const title = ontologyIri.replace(/[#/]$/, '').split(/[/#]/).pop() || 'Ontology';
  return {
    title,
    ontologyIri,
    namespace: ns,
    prefixes: allPrefixes,
    classes: classes.sort(byName),
    objectProps: objectProps.sort(byName),
    dataProps: dataProps.sort(byName),
    individuals: individuals.sort(byName),
    source: 'file',
    rulesInFile: c.rules,
    ...extra,
  };
}

// ------------------------------------------------------------------ RDF/XML

function rdfAttr(el: Element, local: string): string | null {
  return el.getAttributeNS(RDF, local) ?? (el.getAttribute(`rdf:${local}`) || null);
}

function baseOf(el: Element, fallback: string): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const b = e.getAttributeNS(XML_NS, 'base') ?? e.getAttribute('xml:base');
    if (b) return b;
  }
  return fallback;
}

function elementIri(el: Element): string {
  return (el.namespaceURI ?? '') + el.localName;
}

function readRdfNode(el: Element, c: Collector, docBase: string): string | undefined {
  const base = baseOf(el, docBase);
  const about = rdfAttr(el, 'about');
  const id = rdfAttr(el, 'ID');
  const subject = about !== null ? resolveIri(about, base) : id !== null ? resolveIri(`#${id}`, base) : undefined;
  const isDescription = elementIri(el) === `${RDF}Description`;
  if (subject && elementIri(el) === `${SWRL}Imp`) c.rules += 1;
  const node = subject ? c.node(subject) : undefined;
  if (node && !isDescription) node.types.add(elementIri(el));

  for (const prop of Array.from(el.children)) {
    const p = elementIri(prop);
    const res = rdfAttr(prop, 'resource');
    const target = res !== null ? resolveIri(res, baseOf(prop, docBase)) : undefined;
    // Nested node elements: read them too (e.g. a typed individual inside a property).
    const nested = Array.from(prop.children).map((child) => readRdfNode(child, c, docBase))[0];
    const object = target ?? nested;
    if (!node) continue;
    if (p === `${RDF}type` && object) node.types.add(object);
    else if (p === `${RDFS}subClassOf` && object) node.parents.add(object);
    else if (p === `${RDFS}domain` && object) node.domain ??= object;
    else if (p === `${RDFS}range` && object) node.range ??= object;
    else if (p === `${RDFS}label`) node.label ??= prop.textContent ?? undefined;
    else if (p === `${RDFS}comment`) node.comment ??= prop.textContent ?? undefined;
    else if (!object && prop.children.length === 0) {
      // A literal value: remember its datatype on the property.
      const dt = rdfAttr(prop, 'datatype');
      c.node(p).literalTypes.add(datatypeName(dt ? resolveIri(dt, base) : undefined) ?? 'xsd:string');
    }
  }
  return subject;
}

function readRdfXml(doc: Document, fileName: string): Vocabulary {
  const root = doc.documentElement;
  const c = new Collector();
  const docBase = baseOf(root, 'http://example.org/ontology');
  const prefixes: Record<string, string> = {};
  for (const attr of Array.from(root.attributes)) {
    if (attr.name.startsWith('xmlns:')) prefixes[attr.name.slice(6)] = attr.value;
  }
  let ontologyIri = docBase;
  for (const el of Array.from(root.children)) {
    const s = readRdfNode(el, c, docBase);
    if (s && elementIri(el) === `${OWL}Ontology`) ontologyIri = s;
  }
  const defaultNs = root.getAttribute('xmlns');
  if (defaultNs) prefixes[''] = defaultNs;
  return build(c, ontologyIri, prefixes, { fileName, format: 'RDF/XML' });
}

// ------------------------------------------------------------------ OWL/XML

function readOwlXml(doc: Document, fileName: string): Vocabulary {
  const root = doc.documentElement;
  const base = baseOf(root, root.getAttribute('ontologyIRI') ?? 'http://example.org/ontology');
  const ontologyIri = root.getAttribute('ontologyIRI') ?? base;
  const prefixes: Record<string, string> = {};
  for (const p of Array.from(root.children).filter((e) => e.localName === 'Prefix')) {
    prefixes[p.getAttribute('name') ?? ''] = p.getAttribute('IRI') ?? '';
  }
  const iriOf = (el: Element | undefined): string | undefined => {
    if (!el) return undefined;
    const full = el.getAttribute('IRI');
    if (full !== null) return resolveIri(full, base);
    const abbr = el.getAttribute('abbreviatedIRI');
    if (abbr) {
      const [p, local] = abbr.includes(':') ? abbr.split(/:(.*)/s) : ['', abbr];
      return (prefixes[p] ?? '') + local;
    }
    return undefined;
  };
  const kids = (el: Element): Element[] => Array.from(el.children);
  const c = new Collector();
  const TYPE: Record<string, string> = {
    Class: `${OWL}Class`,
    ObjectProperty: `${OWL}ObjectProperty`,
    DataProperty: `${OWL}DatatypeProperty`,
    NamedIndividual: `${OWL}NamedIndividual`,
  };

  for (const ax of kids(root)) {
    const k = kids(ax);
    const named = (i: number, tag: string): string | undefined => (k[i]?.localName === tag ? iriOf(k[i]) : undefined);
    switch (ax.localName) {
      case 'Declaration': {
        const t = k[0] && TYPE[k[0].localName];
        const i = iriOf(k[0]);
        if (t && i) c.node(i).types.add(t);
        break;
      }
      case 'SubClassOf': {
        const sub = named(0, 'Class');
        const sup = named(1, 'Class');
        if (sub && sup) c.node(sub).parents.add(sup);
        break;
      }
      case 'ObjectPropertyDomain':
      case 'DataPropertyDomain': {
        const p = iriOf(k[0]);
        const d = named(1, 'Class');
        if (p && d) c.node(p).domain ??= d;
        break;
      }
      case 'ObjectPropertyRange': {
        const p = iriOf(k[0]);
        const r = named(1, 'Class');
        if (p && r) c.node(p).range ??= r;
        break;
      }
      case 'DataPropertyRange': {
        const p = iriOf(k[0]);
        const r = named(1, 'Datatype');
        if (p && r) c.node(p).range ??= r;
        break;
      }
      case 'ClassAssertion': {
        const cl = named(0, 'Class');
        const ind = named(1, 'NamedIndividual');
        if (cl && ind) c.node(ind).types.add(cl);
        break;
      }
      case 'DataPropertyAssertion': {
        const p = iriOf(k[0]);
        const lit = k[2];
        if (p && lit?.localName === 'Literal') {
          const dt = lit.getAttribute('datatypeIRI');
          c.node(p).literalTypes.add(datatypeName(dt ?? undefined) ?? 'xsd:string');
        }
        break;
      }
      case 'AnnotationAssertion': {
        const prop = iriOf(k[0]);
        const subj = k[1]?.localName === 'IRI' ? resolveIri(k[1].textContent ?? '', base) : undefined;
        const val = k[2]?.textContent ?? undefined;
        if (subj && prop === `${RDFS}label`) c.node(subj).label ??= val;
        if (subj && prop === `${RDFS}comment`) c.node(subj).comment ??= val;
        break;
      }
      case 'DLSafeRule':
        c.rules += 1;
        break;
    }
  }
  return build(c, ontologyIri, prefixes, { fileName, format: 'OWL/XML' });
}

// ------------------------------------------------------------------ entry point

export function readOwl(text: string, fileName: string): ReadResult {
  const trimmed = text.trimStart();
  if (!trimmed.startsWith('<')) {
    return {
      ok: false,
      error: 'This file is not XML. It may be Turtle or Manchester syntax. In Protégé, use File > Save as... > RDF/XML Syntax, then load that file.',
    };
  }
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(expandEntities(text), 'application/xml');
  } catch {
    return { ok: false, error: 'The file could not be read as XML.' };
  }
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { ok: false, error: 'The XML in this file has an error. Open it in Protégé and save it again.' };
  }
  const root = doc.documentElement;
  if (root.namespaceURI === RDF && root.localName === 'RDF') return { ok: true, vocab: readRdfXml(doc, fileName) };
  if (root.namespaceURI === OWL && root.localName === 'Ontology') return { ok: true, vocab: readOwlXml(doc, fileName) };
  return {
    ok: false,
    error: 'This XML file is not an ontology in RDF/XML or OWL/XML. In Protégé, save it as RDF/XML Syntax and try again.',
  };
}
