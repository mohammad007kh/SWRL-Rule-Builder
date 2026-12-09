import { describe, expect, it } from 'vitest';
import { owlapiJava, swrlapiJava, javaIdent, javaString } from '../src/model/javaCode';
import { exampleRules } from '../src/model/ruleOps';
import { SAMPLE_VOCABULARY } from '../src/model/sample';
import { argText, literalText, ruleText } from '../src/model/swrlText';
import type { Rule } from '../src/model/types';

const [adult, fine] = exampleRules();
const opts = { className: 'LibraryRules', fileName: 'library.owl' };

describe('SWRL text', () => {
  it('writes a rule in Protégé syntax', () => {
    expect(ruleText(adult)).toBe(
      'Member(?m) ^ hasAge(?m, ?a) ^ swrlb:greaterThanOrEqual(?a, "18"^^xsd:int) -> Adult(?m)',
    );
  });

  it('writes literals with their type, strings and booleans plainly', () => {
    expect(literalText('18', 'xsd:int')).toBe('"18"^^xsd:int');
    expect(literalText('0.5', 'xsd:double')).toBe('"0.5"^^xsd:double');
    expect(literalText('He said "hi"', 'xsd:string')).toBe('"He said \\"hi\\""');
    expect(literalText('true', 'xsd:boolean')).toBe('true');
    expect(literalText('2026-01-31', 'xsd:date')).toBe('"2026-01-31"^^xsd:date');
  });

  it('shows empty slots and individuals', () => {
    expect(argText({ kind: 'empty' })).toBe('___');
    expect(argText({ kind: 'ind', name: 'SciFi' })).toBe('SciFi');
  });

  it('writes sameAs and differentFrom', () => {
    const rule: Rule = {
      id: 'r', name: 'R', comment: '', enabled: true,
      body: [{ id: 'a', kind: 'different', predicate: '', args: [{ kind: 'var', name: 'x' }, { kind: 'var', name: 'y' }] }],
      head: [{ id: 'b', kind: 'same', predicate: '', args: [{ kind: 'var', name: 'x' }, { kind: 'var', name: 'y' }] }],
    };
    expect(ruleText(rule)).toBe('differentFrom(?x, ?y) -> sameAs(?x, ?y)');
  });
});

describe('Java code', () => {
  it('escapes Java strings and identifiers', () => {
    expect(javaString('a "b" \\ c')).toBe('"a \\"b\\" \\\\ c"');
    expect(javaIdent('1 bad-name')).toBe('_1_bad_name');
  });

  it('SWRLAPI form has one createSWRLRule per rule and infer()', () => {
    const code = swrlapiJava([adult, fine], SAMPLE_VOCABULARY, opts);
    expect(code.match(/createSWRLRule\(/g)).toHaveLength(2);
    expect(code).toContain('ruleEngine.createSWRLRule("R1_AdultMember",');
    expect(code).toContain('swrlb:greaterThanOrEqual(?a, \\"18\\"^^xsd:int)');
    expect(code).toContain('"A member aged 18 or more is an adult.", true);');
    expect(code).toContain('ruleEngine.infer();');
    expect(code).toContain('public class LibraryRules {');
  });

  it('SWRLAPI form warns that infer() still runs a disabled rule', () => {
    const code = swrlapiJava([{ ...adult, enabled: false }, fine], SAMPLE_VOCABULARY, opts);
    expect(code).toContain('"A member aged 18 or more is an adult.", false);');
    expect(code).toContain('// Disabled: SWRLAPI ignores the flag. infer() still runs this rule and the saved');
    expect(code.match(/Disabled:/g)).toHaveLength(1);
  });

  it('OWL API form builds every atom and the label annotation', () => {
    const code = owlapiJava([adult], SAMPLE_VOCABULARY, opts);
    expect(code).toContain('static final String NS = "http://example.org/library#";');
    expect(code).toContain('SWRLVariable vM = f.getSWRLVariable(IRI.create(NS + "m"));');
    expect(code).toContain('f.getSWRLClassAtom(f.getOWLClass(IRI.create(NS + "Member")), vM)');
    expect(code).toContain('f.getSWRLDataPropertyAtom(f.getOWLDataProperty(IRI.create(NS + "hasAge")), vM, vA)');
    expect(code).toContain('IRI.create(SWRLB + "greaterThanOrEqual")');
    expect(code).toContain('f.getSWRLLiteralArgument(f.getOWLLiteral("18", OWL2Datatype.XSD_INT))');
    expect(code).toContain('f.getOWLAnnotation(f.getRDFSLabel(), f.getOWLLiteral("R1_AdultMember"))');
    expect(code).toContain('SWRLRule rule = f.getSWRLRule(body, head, notes);');
    expect(code).toContain('addRule_R1_AdultMember(m, f, o);');
  });

  it('OWL API form uses getOWLDatatype for xsd:date', () => {
    const rule: Rule = {
      ...adult,
      body: [
        { id: 'a', kind: 'data', predicate: 'dueDate', args: [{ kind: 'var', name: 'l' }, { kind: 'lit', value: '2026-01-01', datatype: 'xsd:date' }] },
      ],
      head: [{ id: 'b', kind: 'class', predicate: 'OverdueLoan', args: [{ kind: 'var', name: 'l' }] }],
    };
    expect(owlapiJava([rule], SAMPLE_VOCABULARY, opts)).toContain(
      'f.getOWLLiteral("2026-01-01", f.getOWLDatatype(IRI.create(XSD + "date")))',
    );
  });

  it('OWL API form uses the full IRI for names outside the namespace', () => {
    const vocab = {
      ...SAMPLE_VOCABULARY,
      classes: [...SAMPLE_VOCABULARY.classes, { iri: 'http://other.org/x#Thing2', name: 'o:Thing2', parents: [] }],
    };
    const rule: Rule = { ...adult, head: [{ id: 'h', kind: 'class', predicate: 'o:Thing2', args: [{ kind: 'var', name: 'm' }] }] };
    expect(owlapiJava([rule], vocab, opts)).toContain('IRI.create("http://other.org/x#Thing2")');
  });
});
