// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expandEntities, readOwl, resolveIri } from '../src/model/owlReader';
import { SAMPLE_VOCABULARY } from '../src/model/sample';
import { sampleRdfXml } from '../src/model/sampleOwl';

const names = (list: readonly { name: string }[]): string[] => list.map((x) => x.name).sort();

function mustRead(text: string, file = 'test.owl') {
  const r = readOwl(text, file);
  if (!r.ok) throw new Error(r.error);
  return r.vocab;
}

describe('IRI helpers', () => {
  it('resolves relative IRIs', () => {
    expect(resolveIri('#Book', 'http://ex.org/lib')).toBe('http://ex.org/lib#Book');
    expect(resolveIri('http://a.org/x#Y', 'http://ex.org/lib')).toBe('http://a.org/x#Y');
  });

  it('expands DTD entities like Protégé writes them', () => {
    const t = '<!DOCTYPE rdf:RDF [<!ENTITY xsd "http://www.w3.org/2001/XMLSchema#" >]><a b="&xsd;int"/>';
    expect(expandEntities(t)).toBe('<a b="http://www.w3.org/2001/XMLSchema#int"/>');
  });
});

describe('RDF/XML', () => {
  it('reads back every name of the sample file (round trip)', () => {
    const v = mustRead(sampleRdfXml(), 'library.owl');
    expect(v.format).toBe('RDF/XML');
    expect(v.namespace).toBe('http://example.org/library#');
    expect(names(v.classes)).toEqual(names(SAMPLE_VOCABULARY.classes));
    expect(names(v.objectProps)).toEqual(names(SAMPLE_VOCABULARY.objectProps));
    expect(names(v.dataProps)).toEqual(names(SAMPLE_VOCABULARY.dataProps));
    expect(names(v.individuals)).toEqual(names(SAMPLE_VOCABULARY.individuals));
    expect(v.classes.find((c) => c.name === 'Adult')?.parents).toEqual(['Member']);
    expect(v.dataProps.find((p) => p.name === 'hasAge')?.range).toBe('xsd:int');
    expect(v.objectProps.find((p) => p.name === 'loanOf')).toMatchObject({ domain: 'Loan', range: 'Item' });
    expect(v.individuals.find((i) => i.name === 'B01')?.types).toEqual(['Book']);
  });

  it('reads Protégé style files with entities, typed nodes and swrl:Imp', () => {
    const text = `<?xml version="1.0"?>
<!DOCTYPE rdf:RDF [ <!ENTITY xsd "http://www.w3.org/2001/XMLSchema#" > ]>
<rdf:RDF xmlns="http://ex.org/zoo#" xml:base="http://ex.org/zoo"
  xmlns:owl="http://www.w3.org/2002/07/owl#" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
  xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#" xmlns:swrl="http://www.w3.org/2003/11/swrl#">
  <owl:Ontology rdf:about="http://ex.org/zoo"/>
  <owl:Class rdf:about="#Animal"/>
  <owl:Class rdf:about="#Lion"><rdfs:subClassOf rdf:resource="#Animal"/>
    <rdfs:subClassOf><owl:Restriction><owl:onProperty rdf:resource="#eats"/><owl:someValuesFrom rdf:resource="#Animal"/></owl:Restriction></rdfs:subClassOf>
  </owl:Class>
  <owl:ObjectProperty rdf:about="#eats"/>
  <owl:DatatypeProperty rdf:about="#weight"><rdfs:range rdf:resource="&xsd;double"/></owl:DatatypeProperty>
  <owl:DatatypeProperty rdf:about="#nick"/>
  <Lion rdf:about="#Leo"><weight rdf:datatype="&xsd;double">190.5</weight><nick>Leo</nick></Lion>
  <rdf:Description rdf:about="#Zara"><rdf:type rdf:resource="#Animal"/></rdf:Description>
  <swrl:Imp rdf:about="urn:swrl:rule1"/>
  <swrl:Variable rdf:about="urn:swrl:var#x"/>
</rdf:RDF>`;
    const v = mustRead(text);
    expect(names(v.classes)).toEqual(['Animal', 'Lion']);
    expect(v.classes.find((c) => c.name === 'Lion')?.parents).toEqual(['Animal']);
    expect(v.dataProps.find((p) => p.name === 'weight')?.range).toBe('xsd:double');
    expect(v.dataProps.find((p) => p.name === 'nick')).toMatchObject({ range: 'xsd:string', rangeGuessed: true });
    expect(names(v.individuals)).toEqual(['Leo', 'Zara']);
    expect(v.rulesInFile).toBe(1);
  });
});

describe('OWL/XML', () => {
  it('reads declarations, ranges, assertions and DLSafeRule count', () => {
    const text = `<?xml version="1.0"?>
<Ontology xmlns="http://www.w3.org/2002/07/owl#" xml:base="http://ex.org/zoo" ontologyIRI="http://ex.org/zoo">
  <Prefix name="xsd" IRI="http://www.w3.org/2001/XMLSchema#"/>
  <Declaration><Class IRI="#Animal"/></Declaration>
  <Declaration><Class IRI="#Lion"/></Declaration>
  <Declaration><ObjectProperty IRI="#eats"/></Declaration>
  <Declaration><DataProperty IRI="#weight"/></Declaration>
  <Declaration><DataProperty IRI="#age"/></Declaration>
  <Declaration><NamedIndividual IRI="#Leo"/></Declaration>
  <SubClassOf><Class IRI="#Lion"/><Class IRI="#Animal"/></SubClassOf>
  <ObjectPropertyDomain><ObjectProperty IRI="#eats"/><Class IRI="#Animal"/></ObjectPropertyDomain>
  <DataPropertyRange><DataProperty IRI="#weight"/><Datatype abbreviatedIRI="xsd:double"/></DataPropertyRange>
  <ClassAssertion><Class IRI="#Lion"/><NamedIndividual IRI="#Leo"/></ClassAssertion>
  <DataPropertyAssertion><DataProperty IRI="#age"/><NamedIndividual IRI="#Leo"/>
    <Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#integer">7</Literal></DataPropertyAssertion>
  <DLSafeRule><Body/><Head/></DLSafeRule>
</Ontology>`;
    const v = mustRead(text);
    expect(v.format).toBe('OWL/XML');
    expect(v.namespace).toBe('http://ex.org/zoo#');
    expect(v.classes.find((c) => c.name === 'Lion')?.parents).toEqual(['Animal']);
    expect(v.objectProps[0]).toMatchObject({ name: 'eats', domain: 'Animal' });
    expect(v.dataProps.find((p) => p.name === 'weight')?.range).toBe('xsd:double');
    expect(v.dataProps.find((p) => p.name === 'age')).toMatchObject({ range: 'xsd:integer', rangeGuessed: true });
    expect(v.individuals).toEqual([expect.objectContaining({ name: 'Leo', types: ['Lion'] })]);
    expect(v.rulesInFile).toBe(1);
  });
});

describe('errors', () => {
  it('explains Turtle and broken XML', () => {
    const t = readOwl('@prefix : <http://x#> .', 'a.ttl');
    expect(t.ok).toBe(false);
    if (!t.ok) expect(t.error).toBe('notXml');
    expect(readOwl('<rdf:RDF', 'a.owl')).toMatchObject({ ok: false, error: 'badXml' });
    expect(readOwl('<html></html>', 'a.html')).toMatchObject({ ok: false, error: 'notOntology' });
  });
});

// Local-only checks against course files in the gitignored fixtures-local/ folder.
// They are skipped on other computers.
const local = (f: string): string => `fixtures-local/${f}`;
describe.skipIf(!existsSync(local('course-owlxml.owl')))('local course files', () => {
  it('OWL/XML course file: all names and 7 rules', () => {
    const v = mustRead(readFileSync(local('course-owlxml.owl'), 'utf8'));
    expect(v.rulesInFile).toBe(7);
    expect(v.classes.length).toBeGreaterThanOrEqual(8);
    expect(v.individuals.length).toBeGreaterThanOrEqual(20);
    expect(v.dataProps.length).toBe(7);
    expect(v.classes.every((c) => !c.name.includes(':'))).toBe(true);
  });

  it.each(['course-rdfxml.owl', 'assignment-rdfxml.owl'])('RDF/XML file %s loads with short names', (f) => {
    const v = mustRead(readFileSync(local(f), 'utf8'));
    expect(v.classes.length).toBeGreaterThan(0);
    expect(v.individuals.length).toBeGreaterThan(0);
    expect(v.classes.every((c) => !c.name.startsWith('<'))).toBe(true);
  });
});
