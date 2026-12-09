// Writes the library sample as an RDF/XML file that Protégé can open.
// Students open it in Protégé, then paste the SWRL text from this tool into SWRLTab.

import { SAMPLE_FACTS, SAMPLE_IRI, SAMPLE_NS, SAMPLE_VOCABULARY } from './sample';

const XSD = 'http://www.w3.org/2001/XMLSchema#';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const res = (name: string): string => `${SAMPLE_NS}${name}`;
const xsd = (dt: string): string => XSD + dt.replace(/^xsd:/, '');

export function sampleRdfXml(): string {
  const v = SAMPLE_VOCABULARY;
  const out: string[] = [
    '<?xml version="1.0"?>',
    `<rdf:RDF xmlns="${SAMPLE_NS}"`,
    `     xml:base="${SAMPLE_IRI}"`,
    '     xmlns:owl="http://www.w3.org/2002/07/owl#"',
    '     xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"',
    '     xmlns:xml="http://www.w3.org/XML/1998/namespace"',
    `     xmlns:xsd="${XSD}"`,
    '     xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#">',
    `    <owl:Ontology rdf:about="${SAMPLE_IRI}">`,
    '        <rdfs:comment>Library sample for the SWRL Rule Builder. Original example data.</rdfs:comment>',
    '    </owl:Ontology>',
    '',
  ];
  for (const p of v.objectProps) {
    out.push(`    <owl:ObjectProperty rdf:about="${res(p.name)}">`);
    if (p.domain) out.push(`        <rdfs:domain rdf:resource="${res(p.domain)}"/>`);
    if (p.range) out.push(`        <rdfs:range rdf:resource="${res(p.range)}"/>`);
    if (p.comment) out.push(`        <rdfs:comment>${esc(p.comment)}</rdfs:comment>`);
    out.push('    </owl:ObjectProperty>');
  }
  out.push('');
  for (const p of v.dataProps) {
    out.push(`    <owl:DatatypeProperty rdf:about="${res(p.name)}">`);
    if (p.domain) out.push(`        <rdfs:domain rdf:resource="${res(p.domain)}"/>`);
    if (p.range) out.push(`        <rdfs:range rdf:resource="${xsd(p.range)}"/>`);
    if (p.comment) out.push(`        <rdfs:comment>${esc(p.comment)}</rdfs:comment>`);
    out.push('    </owl:DatatypeProperty>');
  }
  out.push('');
  for (const c of v.classes) {
    out.push(`    <owl:Class rdf:about="${res(c.name)}">`);
    for (const parent of c.parents) out.push(`        <rdfs:subClassOf rdf:resource="${res(parent)}"/>`);
    if (c.comment) out.push(`        <rdfs:comment>${esc(c.comment)}</rdfs:comment>`);
    out.push('    </owl:Class>');
  }
  out.push('');
  for (const i of v.individuals) {
    out.push(`    <owl:NamedIndividual rdf:about="${res(i.name)}">`);
    for (const t of i.types) out.push(`        <rdf:type rdf:resource="${res(t)}"/>`);
    for (const f of SAMPLE_FACTS.filter((x) => x.subject === i.name)) {
      if (f.datatype) {
        out.push(`        <${f.property} rdf:datatype="${xsd(f.datatype)}">${esc(f.object)}</${f.property}>`);
      } else {
        out.push(`        <${f.property} rdf:resource="${res(f.object)}"/>`);
      }
    }
    out.push('    </owl:NamedIndividual>');
  }
  out.push('</rdf:RDF>', '');
  return out.join('\n');
}
