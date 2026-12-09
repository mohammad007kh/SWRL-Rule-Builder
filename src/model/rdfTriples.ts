// A small RDF/XML -> triples reader, enough for the files Protégé and the OWL API write:
// node elements (typed or rdf:Description, rdf:about / rdf:ID / rdf:nodeID / blank),
// property elements with rdf:resource, rdf:nodeID, a nested node, a literal (rdf:datatype, xml:lang),
// property attributes, and rdf:parseType "Resource", "Collection" and "Literal".

import { RDF, XML_NS, XMLNS_NS, baseOf, elementIri, langOf, rdfAttr, resolveIri } from './xmlUtil';

/** A node is an IRI, or a blank node written as "_:id". */
export type Term =
  | { readonly t: 'node'; readonly v: string }
  | { readonly t: 'lit'; readonly v: string; readonly dt?: string; readonly lang?: string };

export interface Triple {
  readonly s: string;
  readonly p: string;
  readonly o: Term;
}

export const RDF_TYPE = `${RDF}type`;
export const RDF_FIRST = `${RDF}first`;
export const RDF_REST = `${RDF}rest`;
export const RDF_NIL = `${RDF}nil`;

const SYNTAX_ATTRS = new Set(['about', 'ID', 'nodeID', 'resource', 'datatype', 'parseType', 'bagID', 'aboutEach', 'aboutEachPrefix']);

const node = (v: string): Term => ({ t: 'node', v });

export function isBlank(v: string): boolean {
  return v.startsWith('_:');
}

class Reader {
  readonly triples: Triple[] = [];
  private blanks = 0;

  constructor(private readonly docBase: string) {}

  private add(s: string, p: string, o: Term): void {
    this.triples.push({ s, p, o });
  }

  private fresh(): string {
    this.blanks += 1;
    return `_:g${this.blanks}`;
  }

  /** Property attributes: every attribute that is not RDF/XML syntax, xml:* or a namespace declaration. */
  private propertyAttrs(el: Element): Attr[] {
    return Array.from(el.attributes).filter((a) => {
      if (a.namespaceURI === XMLNS_NS || a.name === 'xmlns' || a.name.startsWith('xmlns:')) return false;
      if (a.namespaceURI === XML_NS || a.name.startsWith('xml:')) return false;
      if (a.namespaceURI === RDF && SYNTAX_ATTRS.has(a.localName)) return false;
      return !!a.namespaceURI;
    });
  }

  private addAttrs(s: string, el: Element, attrs: readonly Attr[]): void {
    for (const a of attrs) {
      const p = (a.namespaceURI ?? '') + a.localName;
      if (p === RDF_TYPE) this.add(s, p, node(resolveIri(a.value, baseOf(el, this.docBase))));
      else this.add(s, p, { t: 'lit', v: a.value, lang: langOf(el) });
    }
  }

  nodeElement(el: Element): string {
    const base = baseOf(el, this.docBase);
    const about = rdfAttr(el, 'about');
    const id = rdfAttr(el, 'ID');
    const nodeId = rdfAttr(el, 'nodeID');
    const s =
      about !== null ? resolveIri(about, base)
        : id !== null ? resolveIri(`#${id}`, base)
          : nodeId !== null ? `_:n_${nodeId}`
            : this.fresh();
    if (elementIri(el) !== `${RDF}Description`) this.add(s, RDF_TYPE, node(elementIri(el)));
    this.addAttrs(s, el, this.propertyAttrs(el));
    for (const child of Array.from(el.children)) this.propertyElement(s, child);
    return s;
  }

  private collection(items: readonly string[]): string {
    let rest = RDF_NIL;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const cell = this.fresh();
      this.add(cell, RDF_FIRST, node(items[i]));
      this.add(cell, RDF_REST, node(rest));
      rest = cell;
    }
    return rest;
  }

  private propertyElement(s: string, el: Element): void {
    const p = elementIri(el);
    const base = baseOf(el, this.docBase);
    const parseType = rdfAttr(el, 'parseType');
    const kids = Array.from(el.children);
    if (parseType === 'Resource') {
      const o = this.fresh();
      this.add(s, p, node(o));
      for (const k of kids) this.propertyElement(o, k);
      return;
    }
    if (parseType === 'Collection') {
      this.add(s, p, node(this.collection(kids.map((k) => this.nodeElement(k)))));
      return;
    }
    if (parseType !== null) {
      this.add(s, p, { t: 'lit', v: el.innerHTML, dt: `${RDF}XMLLiteral` });
      return;
    }
    const res = rdfAttr(el, 'resource');
    const nodeId = rdfAttr(el, 'nodeID');
    const attrs = this.propertyAttrs(el);
    let o: string | undefined;
    if (res !== null) o = resolveIri(res, base);
    else if (nodeId !== null) o = `_:n_${nodeId}`;
    else if (kids.length > 0) o = this.nodeElement(kids[0]);
    else if (attrs.length > 0) o = this.fresh();
    if (o === undefined) {
      const dt = rdfAttr(el, 'datatype');
      this.add(s, p, { t: 'lit', v: el.textContent ?? '', dt: dt ? resolveIri(dt, base) : undefined, lang: langOf(el) });
      return;
    }
    this.add(s, p, node(o));
    this.addAttrs(o, el, attrs);
  }
}

/** All triples of an rdf:RDF document element, in document order. */
export function readTriples(root: Element, docBase: string): Triple[] {
  const reader = new Reader(docBase);
  for (const el of Array.from(root.children)) reader.nodeElement(el);
  return reader.triples;
}

/** Triples indexed by subject and predicate. */
export class Graph {
  private readonly index = new Map<string, Map<string, Term[]>>();

  constructor(readonly triples: readonly Triple[]) {
    for (const t of triples) {
      let byP = this.index.get(t.s);
      if (!byP) {
        byP = new Map();
        this.index.set(t.s, byP);
      }
      const list = byP.get(t.p) ?? [];
      list.push(t.o);
      byP.set(t.p, list);
    }
  }

  all(s: string, p: string): readonly Term[] {
    return this.index.get(s)?.get(p) ?? [];
  }

  one(s: string, p: string): Term | undefined {
    return this.all(s, p)[0];
  }

  hasType(s: string, type: string): boolean {
    return this.all(s, RDF_TYPE).some((o) => o.t === 'node' && o.v === type);
  }

  /** Items of an rdf:List, or undefined when the list is broken (missing rest, a cycle, ...). */
  list(head: Term | undefined): Term[] | undefined {
    const out: Term[] = [];
    const seen = new Set<string>();
    let cur = head;
    while (cur && cur.t === 'node' && cur.v !== RDF_NIL) {
      if (seen.has(cur.v)) return undefined;
      seen.add(cur.v);
      const first = this.one(cur.v, RDF_FIRST);
      if (!first) return undefined;
      out.push(first);
      cur = this.one(cur.v, RDF_REST);
    }
    return cur && cur.t === 'node' ? out : undefined;
  }
}
