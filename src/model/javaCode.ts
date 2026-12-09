// Rule -> Java code, in the two styles used with Protégé ontologies:
// 1. SWRLAPI: one line of SWRL text per rule (createSWRLRule).
// 2. OWL API: the rule built atom by atom (getSWRLClassAtom, getSWRLRule, ...).

import { ruleText } from './swrlText';
import type { Arg, Atom, Rule, Vocabulary } from './types';
import { SWRLB, XSD } from './types';

const SWRLA_ENABLED = 'http://swrl.stanford.edu/ontologies/3.3/swrla.owl#isRuleEnabled';

export interface JavaOptions {
  readonly className: string;
  readonly fileName: string; // ontology file the program loads, e.g. library.owl
}

export function javaString(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

/** A safe Java identifier from any text. */
export function javaIdent(text: string): string {
  const clean = text.replace(/[^A-Za-z0-9_]/g, '_');
  return /^[0-9]/.test(clean) ? `_${clean}` : clean || '_';
}

const indent = (lines: string[], n: number): string[] => lines.map((l) => (l ? ' '.repeat(n) + l : l));

// ---------------------------------------------------------------- SWRLAPI

export function swrlapiJava(rules: readonly Rule[], vocab: Vocabulary, opts: JavaOptions): string {
  const calls = rules.flatMap((r) => {
    const text = javaString(ruleText(r));
    const lines = [`// ${r.name}${r.comment ? `: ${r.comment}` : ''}`];
    if (!r.enabled) {
      // Verified with SWRLAPI 2.0.11 (docs/VERIFICATION.md): infer() runs disabled SWRL rules
      // and the axiom it writes says isRuleEnabled true.
      lines.push('// Disabled: SWRLAPI ignores the flag. infer() still runs this rule and the saved', '// file marks it enabled. Leave this call out if the rule must not fire.');
    }
    if (r.comment || !r.enabled) {
      lines.push(
        `ruleEngine.createSWRLRule(${javaString(r.name)},`,
        `        ${text},`,
        `        ${javaString(r.comment)}, ${r.enabled});`,
      );
    } else {
      lines.push(`ruleEngine.createSWRLRule(${javaString(r.name)},`, `        ${text});`);
    }
    return [...lines, ''];
  });
  return [
    'import java.io.File;',
    'import org.semanticweb.owlapi.apibinding.OWLManager;',
    'import org.semanticweb.owlapi.model.OWLOntology;',
    'import org.semanticweb.owlapi.model.OWLOntologyManager;',
    'import org.swrlapi.core.SWRLRuleEngine;',
    'import org.swrlapi.factory.SWRLAPIFactory;',
    '',
    `public class ${javaIdent(opts.className)} {`,
    '',
    '    public static void main(String[] args) throws Exception {',
    '        OWLOntologyManager manager = OWLManager.createOWLOntologyManager();',
    `        OWLOntology ontology = manager.loadOntologyFromOntologyDocument(new File(${javaString(opts.fileName)}));`,
    '',
    '        // Short names like Member are read in the default namespace of the ontology:',
    `        // ${vocab.namespace}`,
    '        SWRLRuleEngine ruleEngine = SWRLAPIFactory.createSWRLRuleEngine(ontology);',
    '',
    ...indent(calls, 8),
    '        // Run the rules (same as OWL+SWRL -> Drools, Run Drools, Drools -> OWL)',
    '        ruleEngine.infer();',
    '        manager.saveOntology(ontology);',
    '    }',
    '}',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------- OWL API

const OWL2_DATATYPE: Readonly<Record<string, string>> = {
  'xsd:int': 'XSD_INT',
  'xsd:integer': 'XSD_INTEGER',
  'xsd:double': 'XSD_DOUBLE',
  'xsd:decimal': 'XSD_DECIMAL',
  'xsd:float': 'XSD_FLOAT',
  'xsd:string': 'XSD_STRING',
  'xsd:boolean': 'XSD_BOOLEAN',
  'xsd:dateTime': 'XSD_DATE_TIME',
};

interface Ctx {
  readonly vocab: Vocabulary;
  readonly vars: ReadonlyMap<string, string>; // ?name -> Java variable
}

function iriExpr(name: string, list: readonly { name: string; iri: string }[], vocab: Vocabulary): string {
  const iri = list.find((e) => e.name === name)?.iri ?? vocab.namespace + name;
  if (iri.startsWith(vocab.namespace)) return `IRI.create(NS + ${javaString(iri.slice(vocab.namespace.length))})`;
  return `IRI.create(${javaString(iri)})`;
}

function literalExpr(value: string, datatype: string): string {
  const constant = OWL2_DATATYPE[datatype];
  if (constant) return `f.getOWLLiteral(${javaString(value)}, OWL2Datatype.${constant})`;
  const local = datatype.replace(/^xsd:/, '');
  return `f.getOWLLiteral(${javaString(value)}, f.getOWLDatatype(IRI.create(XSD + ${javaString(local)})))`;
}

function argExpr(arg: Arg, ctx: Ctx, asIndividual: boolean): string {
  switch (arg.kind) {
    case 'var':
      return ctx.vars.get(arg.name) ?? 'null';
    case 'ind': {
      const iri = iriExpr(arg.name, ctx.vocab.individuals, ctx.vocab);
      return `f.getSWRLIndividualArgument(f.getOWLNamedIndividual(${iri}))`;
    }
    case 'lit':
      return asIndividual
        ? '/* a literal cannot be used here */ null'
        : `f.getSWRLLiteralArgument(${literalExpr(arg.value, arg.datatype)})`;
    case 'empty':
      return '/* empty slot */ null';
  }
}

function atomExpr(atom: Atom, ctx: Ctx): string {
  const { vocab } = ctx;
  const a = (i: number, ind: boolean): string => argExpr(atom.args[i] ?? { kind: 'empty' }, ctx, ind);
  switch (atom.kind) {
    case 'class':
      return `f.getSWRLClassAtom(f.getOWLClass(${iriExpr(atom.predicate, vocab.classes, vocab)}), ${a(0, true)})`;
    case 'object':
      return `f.getSWRLObjectPropertyAtom(f.getOWLObjectProperty(${iriExpr(atom.predicate, vocab.objectProps, vocab)}), ${a(0, true)}, ${a(1, true)})`;
    case 'data':
      return `f.getSWRLDataPropertyAtom(f.getOWLDataProperty(${iriExpr(atom.predicate, vocab.dataProps, vocab)}), ${a(0, true)}, ${a(1, false)})`;
    case 'same':
      return `f.getSWRLSameIndividualAtom(${a(0, true)}, ${a(1, true)})`;
    case 'different':
      return `f.getSWRLDifferentIndividualsAtom(${a(0, true)}, ${a(1, true)})`;
    case 'builtin': {
      const args = atom.args.map((x) => argExpr(x, ctx, false)).join(', ');
      return `f.getSWRLBuiltInAtom(IRI.create(SWRLB + ${javaString(atom.predicate)}),\n        Arrays.<SWRLDArgument>asList(${args}))`;
    }
  }
}

function variableNames(rule: Rule): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set(['m', 'f', 'o', 'body', 'head', 'notes', 'rule']);
  for (const atom of [...rule.body, ...rule.head]) {
    for (const arg of atom.args) {
      if (arg.kind !== 'var' || map.has(arg.name)) continue;
      const base = `v${javaIdent(arg.name.charAt(0).toUpperCase() + arg.name.slice(1))}`;
      let name = base;
      let i = 2;
      while (used.has(name)) name = `${base}${i++}`;
      used.add(name);
      map.set(arg.name, name);
    }
  }
  return map;
}

function ruleMethod(rule: Rule, vocab: Vocabulary): string[] {
  const vars = variableNames(rule);
  const ctx: Ctx = { vocab, vars };
  const lines: string[] = [];
  lines.push(`// ${rule.name}: ${ruleText(rule)}`);
  lines.push(`static void addRule_${javaIdent(rule.name)}(OWLOntologyManager m, OWLDataFactory f, OWLOntology o) {`);
  lines.push('    // 1. variables');
  for (const [swrl, java] of vars) {
    lines.push(`    SWRLVariable ${java} = f.getSWRLVariable(IRI.create(NS + ${javaString(swrl)}));`);
  }
  lines.push('', '    // 2. body (IF)', '    Set<SWRLAtom> body = new LinkedHashSet<>();');
  for (const atom of rule.body) lines.push(`    body.add(${atomExpr(atom, ctx)});`);
  lines.push('', '    // 3. head (THEN)', '    Set<SWRLAtom> head = new LinkedHashSet<>();');
  for (const atom of rule.head) lines.push(`    head.add(${atomExpr(atom, ctx)});`);
  lines.push(
    '',
    '    // 4. rule name (rdfs:label), comment and enabled flag, as Protégé stores them',
    '    Set<OWLAnnotation> notes = new HashSet<>();',
    `    notes.add(f.getOWLAnnotation(f.getRDFSLabel(), f.getOWLLiteral(${javaString(rule.name)})));`,
  );
  if (rule.comment) {
    lines.push(`    notes.add(f.getOWLAnnotation(f.getRDFSComment(), f.getOWLLiteral(${javaString(rule.comment)})));`);
  }
  lines.push(
    `    notes.add(f.getOWLAnnotation(f.getOWLAnnotationProperty(IRI.create(SWRLA_ENABLED)), f.getOWLLiteral(${rule.enabled})));`,
    '',
    '    // 5. create the rule and add it to the ontology',
    '    SWRLRule rule = f.getSWRLRule(body, head, notes);',
    '    m.addAxiom(o, rule);',
    '}',
  );
  return lines;
}

export function owlapiJava(rules: readonly Rule[], vocab: Vocabulary, opts: JavaOptions): string {
  const calls = rules.map((r) => `        addRule_${javaIdent(r.name)}(m, f, o);`);
  const methods = rules.flatMap((r) => ['', ...indent(ruleMethod(r, vocab), 4)]);
  return [
    'import java.io.File;',
    'import java.util.Arrays;',
    'import java.util.HashSet;',
    'import java.util.LinkedHashSet;',
    'import java.util.Set;',
    'import org.semanticweb.owlapi.apibinding.OWLManager;',
    'import org.semanticweb.owlapi.model.*;',
    'import org.semanticweb.owlapi.vocab.OWL2Datatype;',
    '',
    `public class ${javaIdent(opts.className)} {`,
    '',
    `    static final String NS = ${javaString(vocab.namespace)};`,
    `    static final String SWRLB = ${javaString(SWRLB)};`,
    `    static final String XSD = ${javaString(XSD)};`,
    `    static final String SWRLA_ENABLED = ${javaString(SWRLA_ENABLED)};`,
    '',
    '    public static void main(String[] args) throws Exception {',
    '        OWLOntologyManager m = OWLManager.createOWLOntologyManager();',
    '        OWLDataFactory f = m.getOWLDataFactory();',
    `        OWLOntology o = m.loadOntologyFromOntologyDocument(new File(${javaString(opts.fileName)}));`,
    '',
    ...calls,
    '',
    '        m.saveOntology(o);',
    '    }',
    ...methods,
    '}',
    '',
  ].join('\n');
}
