// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readOwl } from '../src/model/owlReader';
import { ruleText } from '../src/model/swrlText';
import type { Rule } from '../src/model/types';
import { validateRule } from '../src/model/validate';

function mustRead(text: string, file = 'test.owl') {
  const r = readOwl(text, file);
  if (!r.ok) throw new Error(r.error);
  return r;
}

const byName = (rules: readonly Rule[], name: string): Rule => {
  const r = rules.find((x) => x.name === name);
  if (!r) throw new Error(`no rule ${name}; have ${rules.map((x) => x.name).join(', ')}`);
  return r;
};

// ------------------------------------------------------------------ OWL/XML

const OWX = `<?xml version="1.0"?>
<Ontology xmlns="http://www.w3.org/2002/07/owl#" xml:base="http://ex.org/zoo" ontologyIRI="http://ex.org/zoo">
  <Prefix name="xsd" IRI="http://www.w3.org/2001/XMLSchema#"/>
  <Prefix name="rdfs" IRI="http://www.w3.org/2000/01/rdf-schema#"/>
  <Declaration><Class IRI="#Animal"/></Declaration>
  <Declaration><Class IRI="#Heavy"/></Declaration>
  <Declaration><ObjectProperty IRI="#eats"/></Declaration>
  <Declaration><DataProperty IRI="#weight"/></Declaration>
  <Declaration><DataProperty IRI="#nick"/></Declaration>
  <Declaration><DataProperty IRI="#wild"/></Declaration>
  <Declaration><NamedIndividual IRI="#Leo"/></Declaration>
  <DLSafeRule>
    <Annotation>
      <AnnotationProperty IRI="http://swrl.stanford.edu/ontologies/3.3/swrla.owl#isRuleEnabled"/>
      <Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#boolean">false</Literal>
    </Annotation>
    <Annotation><AnnotationProperty abbreviatedIRI="rdfs:comment"/><Literal>Heavy "big" animals</Literal></Annotation>
    <Annotation><AnnotationProperty abbreviatedIRI="rdfs:label"/><Literal>Z1_Heavy</Literal></Annotation>
    <Body>
      <ClassAtom><Class IRI="#Animal"/><Variable IRI="#a"/></ClassAtom>
      <DataPropertyAtom><DataProperty IRI="#weight"/><Variable IRI="#a"/><Variable IRI="#w"/></DataPropertyAtom>
      <BuiltInAtom IRI="http://www.w3.org/2003/11/swrlb#greaterThan">
        <Variable IRI="#w"/><Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#double">150.5</Literal>
      </BuiltInAtom>
    </Body>
    <Head><ClassAtom><Class IRI="#Heavy"/><Variable IRI="#a"/></ClassAtom></Head>
  </DLSafeRule>
  <DLSafeRule>
    <Body>
      <ObjectPropertyAtom><ObjectProperty IRI="#eats"/><NamedIndividual IRI="#Leo"/><Variable IRI="urn:swrl:var#x"/></ObjectPropertyAtom>
      <DataPropertyAtom><DataProperty abbreviatedIRI=":nick"/><Variable IRI="urn:swrl:var#x"/><Literal>Kit</Literal></DataPropertyAtom>
      <DifferentIndividualsAtom><Variable IRI="urn:swrl:var#x"/><NamedIndividual IRI="#Leo"/></DifferentIndividualsAtom>
      <BuiltInAtom abbreviatedIRI="swrlb:stringConcat">
        <Variable IRI="urn:swrl:var#s"/><Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#string">a</Literal><Literal>b</Literal><Literal>c</Literal>
      </BuiltInAtom>
    </Body>
    <Head>
      <SameIndividualAtom><Variable IRI="urn:swrl:var#x"/><NamedIndividual IRI="#Leo"/></SameIndividualAtom>
      <DataPropertyAtom><DataProperty IRI="#wild"/><Variable IRI="urn:swrl:var#x"/><Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#boolean">true</Literal></DataPropertyAtom>
    </Head>
  </DLSafeRule>
  <DLSafeRule>
    <Annotation><AnnotationProperty abbreviatedIRI="rdfs:label"/><Literal>Z1_Heavy</Literal></Annotation>
    <Body><ClassAtom><Class IRI="#Animal"/><Variable IRI="#a"/></ClassAtom></Body>
    <Head><ClassAtom><Class IRI="http://other.org/x#Thing"/><Variable IRI="#a"/></ClassAtom></Head>
  </DLSafeRule>
  <DLSafeRule>
    <Body><ClassAtom><ObjectIntersectionOf><Class IRI="#Animal"/><Class IRI="#Heavy"/></ObjectIntersectionOf><Variable IRI="#a"/></ClassAtom></Body>
    <Head><ClassAtom><Class IRI="#Heavy"/><Variable IRI="#a"/></ClassAtom></Head>
  </DLSafeRule>
</Ontology>`;

describe('rule import: OWL/XML', () => {
  const r = mustRead(OWX);

  it('imports every simple DLSafeRule, skips the one with a class expression', () => {
    expect(r.vocab.rulesInFile).toBe(4);
    expect(r.rules).toHaveLength(3);
    expect(r.skippedRules).toBe(1);
  });

  it('reads label, comment, enabled and the atoms', () => {
    const z1 = r.rules[0];
    expect(z1).toMatchObject({ name: 'Z1_Heavy', comment: 'Heavy "big" animals', enabled: false });
    expect(ruleText(z1)).toBe('Animal(?a) ^ weight(?a, ?w) ^ swrlb:greaterThan(?w, "150.5"^^xsd:double) -> Heavy(?a)');
  });

  it('handles individuals, plain literals, booleans, same/different and variadic built-ins', () => {
    const r2 = r.rules[1];
    expect(r2).toMatchObject({ name: 'R2_Imported', comment: '', enabled: true });
    expect(ruleText(r2)).toBe(
      'eats(Leo, ?x) ^ nick(?x, "Kit") ^ differentFrom(?x, Leo) ^ swrlb:stringConcat(?s, "a", "b", "c") -> sameAs(?x, Leo) ^ wild(?x, true)',
    );
    expect(new Set([...r2.body, ...r2.head].map((a) => a.id)).size).toBe(6);
  });

  it('makes names unique and keeps IRIs outside the namespace', () => {
    expect(r.rules[2].name).toBe('Z1_Heavy_2');
    expect(ruleText(r.rules[2])).toBe('Animal(?a) -> <http://other.org/x#Thing>(?a)');
  });

  it('imported rules are valid against the vocabulary of the same file', () => {
    const errors = validateRule(r.rules[0], r.rules, r.vocab).filter((m) => m.severity === 'error');
    expect(errors).toEqual([]);
  });
});

// ------------------------------------------------------------------ RDF/XML

const RDF = `<?xml version="1.0"?>
<!DOCTYPE rdf:RDF [
  <!ENTITY swrl "http://www.w3.org/2003/11/swrl#" >
  <!ENTITY xsd "http://www.w3.org/2001/XMLSchema#" >
]>
<rdf:RDF xmlns="http://ex.org/zoo#" xml:base="http://ex.org/zoo"
  xmlns:owl="http://www.w3.org/2002/07/owl#" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
  xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#" xmlns:swrl="http://www.w3.org/2003/11/swrl#"
  xmlns:swrlb="http://www.w3.org/2003/11/swrlb#" xmlns:swrla="http://swrl.stanford.edu/ontologies/3.3/swrla.owl#">
  <owl:Ontology rdf:about="http://ex.org/zoo"/>
  <owl:Class rdf:about="#Animal"/>
  <owl:Class rdf:about="#Heavy"/>
  <owl:ObjectProperty rdf:about="#eats"/>
  <owl:DatatypeProperty rdf:about="#weight"/>
  <owl:NamedIndividual rdf:about="#Leo"/>
  <swrl:Variable rdf:about="#a"/>
  <swrl:Variable rdf:about="#w"/>
  <swrl:Variable rdf:about="urn:swrl:var#y"/>

  <!-- Protégé / OWL API style: nested AtomList descriptions -->
  <rdf:Description>
    <swrla:isRuleEnabled rdf:datatype="&xsd;boolean">true</swrla:isRuleEnabled>
    <rdfs:comment rdf:datatype="&xsd;string">weight rule</rdfs:comment>
    <rdfs:label rdf:datatype="&xsd;string">Z1_Heavy</rdfs:label>
    <rdf:type rdf:resource="&swrl;Imp"/>
    <swrl:body>
      <rdf:Description>
        <rdf:type rdf:resource="&swrl;AtomList"/>
        <rdf:first>
          <rdf:Description>
            <rdf:type rdf:resource="&swrl;ClassAtom"/>
            <swrl:classPredicate rdf:resource="#Animal"/>
            <swrl:argument1 rdf:resource="#a"/>
          </rdf:Description>
        </rdf:first>
        <rdf:rest>
          <rdf:Description>
            <rdf:first>
              <swrl:DatavaluedPropertyAtom>
                <swrl:propertyPredicate rdf:resource="#weight"/>
                <swrl:argument1 rdf:resource="#a"/>
                <swrl:argument2 rdf:resource="#w"/>
              </swrl:DatavaluedPropertyAtom>
            </rdf:first>
            <rdf:rest>
              <rdf:Description>
                <rdf:first>
                  <swrl:BuiltinAtom>
                    <swrl:builtin rdf:resource="http://www.w3.org/2003/11/swrlb#greaterThan"/>
                    <swrl:arguments>
                      <rdf:Description>
                        <rdf:first rdf:resource="#w"/>
                        <rdf:rest>
                          <rdf:Description>
                            <rdf:first rdf:datatype="&xsd;int">150</rdf:first>
                            <rdf:rest rdf:resource="http://www.w3.org/1999/02/22-rdf-syntax-ns#nil"/>
                          </rdf:Description>
                        </rdf:rest>
                      </rdf:Description>
                    </swrl:arguments>
                  </swrl:BuiltinAtom>
                </rdf:first>
                <rdf:rest rdf:resource="http://www.w3.org/1999/02/22-rdf-syntax-ns#nil"/>
              </rdf:Description>
            </rdf:rest>
          </rdf:Description>
        </rdf:rest>
      </rdf:Description>
    </swrl:body>
    <swrl:head rdf:parseType="Collection">
      <swrl:ClassAtom>
        <swrl:classPredicate rdf:resource="#Heavy"/>
        <swrl:argument1 rdf:resource="#a"/>
      </swrl:ClassAtom>
    </swrl:head>
  </rdf:Description>

  <!-- Flat style: rdf:nodeID references, parseType Collection, urn:swrl variables -->
  <swrl:Imp rdf:about="urn:swrl:rule2">
    <swrla:isRuleEnabled rdf:datatype="&xsd;boolean">false</swrla:isRuleEnabled>
    <swrl:body rdf:nodeID="b1"/>
    <swrl:head rdf:nodeID="h1"/>
  </swrl:Imp>
  <rdf:Description rdf:nodeID="b1">
    <rdf:first rdf:nodeID="atom1"/>
    <rdf:rest rdf:parseType="Collection">
      <swrl:SameIndividualAtom>
        <swrl:argument1 rdf:resource="urn:swrl:var#y"/>
        <swrl:argument2 rdf:resource="#Leo"/>
      </swrl:SameIndividualAtom>
    </rdf:rest>
  </rdf:Description>
  <swrl:IndividualPropertyAtom rdf:nodeID="atom1">
    <swrl:propertyPredicate rdf:resource="#eats"/>
    <swrl:argument1 rdf:resource="#Leo"/>
    <swrl:argument2 rdf:resource="urn:swrl:var#y"/>
  </swrl:IndividualPropertyAtom>
  <rdf:List rdf:nodeID="h1">
    <rdf:first rdf:parseType="Resource">
      <rdf:type rdf:resource="&swrl;DifferentIndividualsAtom"/>
      <swrl:argument1 rdf:resource="urn:swrl:var#y"/>
      <swrl:argument2 rdf:resource="#Leo"/>
    </rdf:first>
    <rdf:rest rdf:parseType="Collection">
      <swrl:DatavaluedPropertyAtom>
        <swrl:propertyPredicate rdf:resource="#weight"/>
        <swrl:argument1 rdf:resource="urn:swrl:var#y"/>
        <swrl:argument2>heavy</swrl:argument2>
      </swrl:DatavaluedPropertyAtom>
    </rdf:rest>
  </rdf:List>
</rdf:RDF>`;

describe('rule import: RDF/XML', () => {
  const r = mustRead(RDF);

  it('finds both rules', () => {
    expect(r.vocab.rulesInFile).toBe(2);
    expect(r.rules.map((x) => x.name)).toEqual(['Z1_Heavy', 'R2_Imported']);
    expect(r.skippedRules).toBe(0);
  });

  it('reads nested AtomList descriptions, typed nodes and a Collection head', () => {
    const z1 = r.rules[0];
    expect(z1).toMatchObject({ comment: 'weight rule', enabled: true });
    expect(ruleText(z1)).toBe('Animal(?a) ^ weight(?a, ?w) ^ swrlb:greaterThan(?w, "150"^^xsd:int) -> Heavy(?a)');
  });

  it('follows rdf:nodeID references and parseType Resource', () => {
    const r2 = r.rules[1];
    expect(r2.enabled).toBe(false);
    expect(ruleText(r2)).toBe('eats(Leo, ?y) ^ sameAs(?y, Leo) -> differentFrom(?y, Leo) ^ weight(?y, "heavy")');
  });

  it('does not list rule variables as individuals', () => {
    expect(r.vocab.individuals.map((i) => i.name)).toEqual(['Leo']);
  });
});

// ------------------------------------------------------------------ files written by the OWL API / SWRLAPI
// Made by `npm run verify` (tools/verify, gitignored). Skipped when they are missing.

const GEN = 'tools/verify/generated';
const genFiles = ['rules-swrlapi-rdfxml.owl', 'rules-swrlapi-owlxml.owl', 'rules-owlapi-rdfxml.owl', 'rules-owlapi-owlxml.owl'];
const haveGen = existsSync(`${GEN}/cases.json`) && genFiles.every((f) => existsSync(`${GEN}/${f}`));

/** Body and head of a SWRL text as sorted atom lists. */
function atomSets(text: string): string[][] {
  return text.split(' -> ').map((part) => part.split(' ^ ').sort());
}

interface GenCase {
  readonly name: string;
  readonly enabled: boolean;
  readonly comment: string;
  readonly swrl: string;
}

describe.skipIf(!haveGen)('rule import: files saved by the OWL API (npm run verify)', () => {
  const cases: GenCase[] = haveGen ? JSON.parse(readFileSync(`${GEN}/cases.json`, 'utf8')) : [];

  for (const file of genFiles) {
    it(`${file}: every rule comes back with the same SWRL text`, () => {
      const r = mustRead(readFileSync(`${GEN}/${file}`, 'utf8'), file);
      expect(r.skippedRules).toBe(0);
      expect(r.rules.map((x) => x.name).sort()).toEqual(cases.map((c) => c.name).sort());
      for (const c of cases) {
        const rule = byName(r.rules, c.name);
        // The OWL API RDF/XML writer may reorder the atoms of a body or head (it keeps them in a set);
        // the OWL/XML writer keeps the order. So RDF/XML compares the atoms, OWL/XML the exact text.
        if (file.includes('owlxml')) expect(ruleText(rule), c.name).toBe(c.swrl);
        else expect(atomSets(ruleText(rule)), c.name).toEqual(atomSets(c.swrl));
        expect(rule.comment, c.name).toBe(c.comment);
        // SWRLAPI 2.0.11 stores isRuleEnabled true even for disabled rules (docs/VERIFICATION.md).
        if (file.includes('owlapi')) expect(rule.enabled, c.name).toBe(c.enabled);
        const errors = validateRule(rule, r.rules, r.vocab).filter((m) => m.code === 'E04' || m.code === 'E10');
        expect(errors, c.name).toEqual([]);
      }
    });
  }
});

// ------------------------------------------------------------------ local course files (gitignored, skipped elsewhere)

const local = (f: string): string => `fixtures-local/${f}`;

function checkLocal(file: string): Rule[] {
  const r = mustRead(readFileSync(local(file), 'utf8'), file);
  expect(r.skippedRules).toBe(0);
  expect(r.rules).toHaveLength(r.vocab.rulesInFile ?? 0);
  for (const rule of r.rules) {
    expect(rule.body.length, rule.name).toBeGreaterThan(0);
    expect(rule.head.length, rule.name).toBeGreaterThan(0);
    const unknown = validateRule(rule, r.rules, r.vocab).filter((m) => m.code === 'E04' || m.code === 'E10');
    expect(unknown, rule.name).toEqual([]);
  }
  return r.rules;
}

describe.skipIf(!existsSync(local('course-owlxml.owl')))('rule import: local OWL/XML course file', () => {
  it('imports all 7 rules with known names', () => {
    expect(checkLocal('course-owlxml.owl')).toHaveLength(7);
  });
});

describe.skipIf(!existsSync(local('assignment-rdfxml.owl')) || !existsSync(local('course-rdfxml.owl')))('rule import: local RDF/XML course files', () => {
  it('imports every rule they have', () => {
    checkLocal('assignment-rdfxml.owl');
    expect(checkLocal('course-rdfxml.owl')).toHaveLength(0);
  });
});
