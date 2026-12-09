// Writes the inputs of the Java verifier into tools/verify/generated/:
//   library.owl          the library sample (sampleRdfXml)
//   cases.json / .tsv    test rules, their SWRL text and the facts we expect Drools to infer
//   java/*.java          the Java code this tool generates, so Maven compiles and runs it
// Verify.java then also writes rules-*-rdfxml.owl / rules-*-owlxml.owl (used by tests/ruleImport.test.ts).
// Run: npx tsx tools/verify/export.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { javaIdent, owlapiJava, swrlapiJava } from '../../src/model/javaCode';
import { exampleRules, newId } from '../../src/model/ruleOps';
import { SAMPLE_VOCABULARY } from '../../src/model/sample';
import { sampleRdfXml } from '../../src/model/sampleOwl';
import { ruleText } from '../../src/model/swrlText';
import type { Arg, Atom, Datatype, Rule } from '../../src/model/types';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, 'generated');

// ------------------------------------------------------------ helpers to write rules

const v = (name: string): Arg => ({ kind: 'var', name });
const i = (name: string): Arg => ({ kind: 'ind', name });
const l = (value: string, datatype: Datatype): Arg => ({ kind: 'lit', value, datatype });
const atom = (kind: Atom['kind'], predicate: string, ...args: Arg[]): Atom => ({ id: newId('a'), kind, predicate, args });
const C = (cls: string, a: Arg): Atom => atom('class', cls, a);
const O = (p: string, a: Arg, b: Arg): Atom => atom('object', p, a, b);
const D = (p: string, a: Arg, b: Arg): Atom => atom('data', p, a, b);
const B = (name: string, ...args: Arg[]): Atom => atom('builtin', name, ...args);

function rule(name: string, body: Atom[], head: Atom[], comment = '', enabled = true): Rule {
  return { id: newId('r'), name, comment, enabled, body, head };
}

// Expected inferred facts. Numbers are compared by value.
type Fact =
  | { t: 'C'; cls: string; ind: string }
  | { t: 'O'; prop: string; s: string; o: string }
  | { t: 'D'; prop: string; s: string; value: string }
  | { t: 'SAME'; a: string; b: string }
  | { t: 'DIFF'; a: string; b: string };

interface Case {
  readonly rule: Rule;
  readonly expected: Fact[];
  /** true: facts that follow from the expected ones (sameAs copies) are allowed in addition. */
  readonly allowExtra?: boolean;
  /** Known SWRLAPI limitation: the engine run must fail with a message containing this text. */
  readonly expectError?: string;
  readonly note: string;
}

const cls = (c: string, ...inds: string[]): Fact[] => inds.map((ind) => ({ t: 'C', cls: c, ind }));

// ------------------------------------------------------------ the cases
// Expectations are computed by hand from SAMPLE_FACTS in src/model/sample.ts.

const [r1, r2] = exampleRules();

const cases: Case[] = [
  { rule: r1, expected: cls('Adult', 'M01', 'M03', 'M04'), note: 'ages 34, 19, 67 are >= 18; 12 is not' },
  {
    rule: r2,
    expected: [
      { t: 'D', prop: 'hasFine', s: 'M01', value: '4.0' },
      { t: 'D', prop: 'hasFine', s: 'M03', value: '3.0' },
    ],
    note: 'Loan1 8 x 0.5, Loan3 3 x 1.0; Loan2 has 0 days late',
  },
  {
    rule: rule('C3_LongBookInteger', [C('Book', v('b')), D('hasPages', v('b'), v('p')), B('greaterThan', v('p'), l('400', 'xsd:integer'))], [C('LongBook', v('b'))]),
    expected: cls('LongBook', 'B01'),
    note: 'xsd:int data vs xsd:integer literal (numeric promotion); 540 > 400',
  },
  {
    rule: rule(
      'C4_Recommend',
      [C('Member', v('m')), O('likesGenre', v('m'), v('g')), C('Item', v('i')), O('hasGenre', v('i'), v('g'))],
      [O('recommendedFor', v('i'), v('m'))],
      'Comment with "quotes" and a back\\slash.',
    ),
    expected: [
      ['B01', 'M01'], ['B02', 'M02'], ['D01', 'M02'], ['B03', 'M03'], ['B02', 'M04'], ['D01', 'M04'],
    ].map(([s, o]) => ({ t: 'O', prop: 'recommendedFor', s, o })),
    note: 'object join on ?g; Item(?i) needs Book/DVD subClassOf Item',
  },
  {
    rule: rule('C5_IndividualConstants', [C('Member', v('m')), O('likesGenre', v('m'), i('SciFi'))], [O('recommendedFor', i('D01'), v('m'))]),
    expected: [{ t: 'O', prop: 'recommendedFor', s: 'D01', o: 'M02' }, { t: 'O', prop: 'recommendedFor', s: 'D01', o: 'M04' }],
    note: 'individual in body and head',
  },
  {
    rule: rule('C6_ReturnedLate', [C('Loan', v('l')), D('dueDate', v('l'), v('d')), D('returnDate', v('l'), v('r')), B('greaterThan', v('r'), v('d'))], [C('OverdueLoan', v('l'))]),
    expected: cls('OverdueLoan', 'Loan1', 'Loan3'),
    expectError: 'expecting string or numeric argument for comparison',
    note: 'KNOWN LIMIT: SWRLAPI cannot order xsd:date values (validator warns W09)',
  },
  {
    rule: rule('C7_DueBeforeDate', [C('Loan', v('l')), D('dueDate', v('l'), v('d')), B('lessThan', v('d'), l('2026-11-15', 'xsd:date'))], [C('OverdueLoan', v('l'))]),
    expected: cls('OverdueLoan', 'Loan1', 'Loan2'),
    expectError: 'expecting string or numeric argument for comparison',
    note: 'KNOWN LIMIT: xsd:date literal in an ordering comparison (W09)',
  },
  {
    rule: rule(
      'C8_EmailFromName',
      [C('Person', v('p')), D('hasName', v('p'), v('n')), B('stringConcat', v('e'), v('n'), l('@', 'xsd:string'), l('library.org', 'xsd:string'))],
      [D('hasEmail', v('p'), v('e'))],
    ),
    expected: [['M01', 'Deniz'], ['M02', 'Sam'], ['M03', 'Lena'], ['M04', 'Omar'], ['L_Staff1', 'Ada']].map(([s, n]) => ({
      t: 'D',
      prop: 'hasEmail',
      s,
      value: `${n}@library.org`,
    })),
    note: 'variadic stringConcat (4 values); Person via subClassOf',
  },
  {
    rule: rule('C9_LongTitle', [C('Book', v('b')), D('hasTitle', v('b'), v('t')), B('stringLength', v('n'), v('t')), B('greaterThan', v('n'), l('21', 'xsd:int'))], [C('LongBook', v('b'))]),
    expected: cls('LongBook', 'B01'),
    note: 'titles have 23, 21 and 21 characters',
  },
  {
    rule: rule('C10_TitleContains', [C('Item', v('x')), D('hasTitle', v('x'), v('t')), B('containsIgnoreCase', v('t'), l('SOUP', 'xsd:string'))], [O('hasGenre', v('x'), i('History'))]),
    expected: [{ t: 'O', prop: 'hasGenre', s: 'B03', o: 'History' }],
    note: 'containsIgnoreCase',
  },
  {
    rule: rule(
      'C11_ChildBySubtract',
      [C('Member', v('m')), D('hasAge', v('m'), v('a')), B('subtract', v('x'), v('a'), l('18', 'xsd:int')), B('lessThan', v('x'), l('0', 'xsd:decimal'))],
      [C('Child', v('m'))],
    ),
    expected: cls('Child', 'M02'),
    note: 'subtract binds ?x; xsd:decimal literal; 12 - 18 < 0',
  },
  {
    rule: rule(
      'C12_AddThree',
      [C('Loan', v('l')), D('daysLate', v('l'), v('d')), B('add', v('t'), v('d'), l('1', 'xsd:int'), l('1', 'xsd:int')), B('equal', v('t'), l('10.0', 'xsd:float'))],
      [C('OverdueLoan', v('l'))],
    ),
    expected: cls('OverdueLoan', 'Loan1'),
    note: 'variadic add; xsd:float literal; 8 + 1 + 1 = 10',
  },
  {
    rule: rule('C13_EvenDays', [C('Loan', v('l')), D('daysLate', v('l'), v('d')), B('mod', v('r'), v('d'), l('2', 'xsd:int')), B('equal', v('r'), l('0', 'xsd:int'))], [C('OverdueLoan', v('l'))]),
    expected: cls('OverdueLoan', 'Loan1', 'Loan2'),
    note: 'mod: 8 and 0 are even, 3 is not',
  },
  {
    rule: rule('C14_FineDouble', [C('Loan', v('l')), D('finePerDay', v('l'), l('0.5', 'xsd:double'))], [C('OverdueLoan', v('l'))]),
    expected: cls('OverdueLoan', 'Loan1', 'Loan2'),
    note: 'xsd:double literal matched in a data property atom',
  },
  {
    rule: rule(
      'C15_Boolean',
      [
        C('Member', v('m')),
        D('hasAge', v('m'), v('a')),
        B('greaterThan', v('a'), l('60', 'xsd:int')),
        B('equal', l('true', 'xsd:boolean'), l('true', 'xsd:boolean')),
      ],
      [C('Adult', v('m'))],
    ),
    expected: cls('Adult', 'M04'),
    note: 'bare true literal (xsd:boolean)',
  },
  {
    rule: rule(
      'C15b_DateTime',
      [C('Member', v('m')), B('lessThan', l('2026-01-01T00:00:00', 'xsd:dateTime'), l('2026-06-01T00:00:00', 'xsd:dateTime'))],
      [C('Adult', v('m'))],
    ),
    expected: [],
    expectError: 'expecting string or numeric argument for comparison',
    note: 'KNOWN LIMIT: xsd:dateTime literals parse and match OWL API, but cannot be ordered (W09)',
  },
  {
    rule: rule(
      'C16_DifferentInHead',
      [C('Member', v('m')), D('hasAge', v('m'), v('a')), B('lessThan', v('a'), l('18', 'xsd:int')), C('Member', v('n')), D('hasAge', v('n'), v('b')), B('greaterThan', v('b'), l('60', 'xsd:int'))],
      [atom('different', '', v('m'), v('n'))],
    ),
    expected: [{ t: 'DIFF', a: 'M02', b: 'M04' }],
    note: 'differentFrom in the head',
  },
  {
    rule: rule('C17_DifferentInBody', [C('Member', v('m')), C('Member', v('n')), atom('different', '', v('m'), v('n'))], [O('recommendedFor', i('B01'), v('m'))]),
    expected: [],
    note: 'no owl:differentFrom facts in the sample (no unique name assumption), so nothing fires',
  },
  {
    rule: rule('C18_SameInHead', [C('Member', v('m')), D('hasName', v('m'), l('Sam', 'xsd:string')), C('Member', v('n')), D('hasAge', v('n'), l('67', 'xsd:int'))], [atom('same', '', v('m'), v('n'))]),
    expected: [{ t: 'SAME', a: 'M02', b: 'M04' }],
    allowExtra: true,
    note: 'sameAs in the head; the engine then copies facts between M02 and M04 (allowed extras)',
  },
  {
    rule: { ...r1, id: newId('r'), name: 'C19_Disabled', enabled: false },
    // KNOWN LIMIT: SWRLAPI 2.0.11 infer() ignores isRuleEnabled for SWRL rules, so R1's facts appear.
    // The harness checks the flag is stored as false in both the parsed and the generated rule.
    expected: cls('Adult', 'M01', 'M03', 'M04'),
    note: 'KNOWN LIMIT: generated code stores isRuleEnabled false; SWRLAPI writes true and still runs it',
  },
];

// ------------------------------------------------------------ write files

const factKey = (f: Fact): string => {
  switch (f.t) {
    case 'C': return `C ${f.cls} ${f.ind}`;
    case 'O': return `O ${f.prop} ${f.s} ${f.o}`;
    case 'D': return `D ${f.prop} ${f.s} ${f.value}`;
    case 'SAME': return `SAME ${f.a} ${f.b}`;
    case 'DIFF': return `DIFF ${f.a} ${f.b}`;
  }
};

const clean = (s: string): string => s.replace(/[\t\n]/g, ' ');

mkdirSync(join(out, 'java'), { recursive: true });
mkdirSync(join(out, 'java5'), { recursive: true });
const owlFile = join(out, 'library.owl');
writeFileSync(owlFile, sampleRdfXml());

const rules = cases.map((c) => c.rule);
writeFileSync(
  join(out, 'cases.json'),
  JSON.stringify(
    cases.map((c) => ({ name: c.rule.name, enabled: c.rule.enabled, comment: c.rule.comment, swrl: ruleText(c.rule), expected: c.expected.map(factKey), allowExtra: !!c.allowExtra, expectError: c.expectError ?? null, note: c.note })),
    null,
    2,
  ),
);
// Tab separated for the Java side: name, method, enabled, allowExtra, comment, swrl, expected facts (|), note, expectError
writeFileSync(
  join(out, 'cases.tsv'),
  cases
    .map((c) =>
      [c.rule.name, `addRule_${javaIdent(c.rule.name)}`, c.rule.enabled, !!c.allowExtra, clean(c.rule.comment), ruleText(c.rule), c.expected.map(factKey).join('|'), clean(c.note), c.expectError ?? ''].join('\t'),
    )
    .join('\n') + '\n',
);

const javaPath = owlFile.replace(/\\/g, '/');
const swrlapi = swrlapiJava(rules, SAMPLE_VOCABULARY, { className: 'SwrlapiGenerated', fileName: javaPath });
const owlapi = owlapiJava(rules, SAMPLE_VOCABULARY, { className: 'OwlapiGenerated', fileName: javaPath });
writeFileSync(join(out, 'java', 'SwrlapiGenerated.java'), swrlapi);
writeFileSync(join(out, 'java', 'OwlapiGenerated.java'), owlapi);
writeFileSync(join(out, 'java5', 'OwlapiGenerated.java'), owlapi);

console.log(`Wrote ${cases.length} cases to ${out}`);
