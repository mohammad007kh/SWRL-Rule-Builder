// Small XML / IRI helpers shared by the .owl readers.

export const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
export const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
export const OWL = 'http://www.w3.org/2002/07/owl#';
export const SWRL = 'http://www.w3.org/2003/11/swrl#';
export const SWRLA = 'http://swrl.stanford.edu/ontologies/3.3/swrla.owl#';
export const XML_NS = 'http://www.w3.org/XML/1998/namespace';
export const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';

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

export function rdfAttr(el: Element, local: string): string | null {
  return el.getAttributeNS(RDF, local) ?? (el.getAttribute(`rdf:${local}`) || null);
}

export function baseOf(el: Element, fallback: string): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const b = e.getAttributeNS(XML_NS, 'base') ?? e.getAttribute('xml:base');
    if (b) return b;
  }
  return fallback;
}

export function langOf(el: Element): string | undefined {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const l = e.getAttributeNS(XML_NS, 'lang') ?? e.getAttribute('xml:lang');
    if (l !== null) return l || undefined;
  }
  return undefined;
}

export function elementIri(el: Element): string {
  return (el.namespaceURI ?? '') + el.localName;
}

/** The last part of an IRI: after '#', else after '/', else after ':'. */
export function localName(iri: string): string {
  const cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'), iri.lastIndexOf(':'));
  return iri.slice(cut + 1);
}
