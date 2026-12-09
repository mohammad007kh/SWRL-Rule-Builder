// An original sample ontology: a small public library.
// Written for this tool; it is not taken from any course material.

import type { DataProp, Datatype, Individual, ObjectProp, OntClass, Vocabulary } from './types';

export const SAMPLE_NS = 'http://example.org/library#';
export const SAMPLE_IRI = 'http://example.org/library';

const iri = (name: string): string => SAMPLE_NS + name;

const cls = (name: string, parents: string[] = [], comment?: string): OntClass => ({
  iri: iri(name),
  name,
  parents,
  comment,
});

const obj = (name: string, domain: string, range: string, comment?: string): ObjectProp => ({
  iri: iri(name),
  name,
  domain,
  range,
  comment,
});

const dat = (name: string, domain: string, range: Datatype, comment?: string): DataProp => ({
  iri: iri(name),
  name,
  domain,
  range,
  comment,
});

const ind = (name: string, ...types: string[]): Individual => ({ iri: iri(name), name, types });

export const SAMPLE_CLASSES: readonly OntClass[] = [
  cls('Person'),
  cls('Member', ['Person'], 'A person who can borrow items.'),
  cls('Adult', ['Member']),
  cls('Child', ['Member']),
  cls('Librarian', ['Person']),
  cls('Item', [], 'Something the library lends.'),
  cls('Book', ['Item']),
  cls('DVD', ['Item']),
  cls('LongBook', ['Book'], 'A book with many pages (filled by a rule).'),
  cls('Loan', [], 'One borrowing of one item by one member.'),
  cls('OverdueLoan', ['Loan'], 'A loan returned after its due date (filled by a rule).'),
  cls('Genre'),
  cls('MemberWithFine', ['Member'], 'A member who must pay a fine (filled by a rule).'),
];

export const SAMPLE_OBJECT_PROPS: readonly ObjectProp[] = [
  obj('hasLoan', 'Member', 'Loan'),
  obj('loanOf', 'Loan', 'Item', 'The item of a loan.'),
  obj('borrows', 'Member', 'Item'),
  obj('hasGenre', 'Item', 'Genre'),
  obj('likesGenre', 'Member', 'Genre'),
  obj('recommendedFor', 'Item', 'Member', 'Filled by a rule.'),
];

export const SAMPLE_DATA_PROPS: readonly DataProp[] = [
  dat('hasName', 'Person', 'xsd:string'),
  dat('hasAge', 'Person', 'xsd:int'),
  dat('hasEmail', 'Person', 'xsd:string'),
  dat('hasTitle', 'Item', 'xsd:string'),
  dat('hasPages', 'Book', 'xsd:int'),
  dat('dueDate', 'Loan', 'xsd:date'),
  dat('returnDate', 'Loan', 'xsd:date'),
  dat('daysLate', 'Loan', 'xsd:int'),
  dat('finePerDay', 'Loan', 'xsd:double'),
  dat('hasFine', 'Member', 'xsd:double', 'Filled by a rule.'),
];

export const SAMPLE_INDIVIDUALS: readonly Individual[] = [
  ind('M01', 'Member'),
  ind('M02', 'Member'),
  ind('M03', 'Member'),
  ind('M04', 'Member'),
  ind('L_Staff1', 'Librarian'),
  ind('B01', 'Book'),
  ind('B02', 'Book'),
  ind('B03', 'Book'),
  ind('D01', 'DVD'),
  ind('Loan1', 'Loan'),
  ind('Loan2', 'Loan'),
  ind('Loan3', 'Loan'),
  ind('SciFi', 'Genre'),
  ind('History', 'Genre'),
  ind('Cooking', 'Genre'),
];

/** Facts of the sample, used only to write sample.owl for Protégé. */
export interface SampleFact {
  readonly subject: string;
  readonly property: string;
  readonly object: string; // individual name, or literal value
  readonly datatype?: Datatype; // set for data facts
}

const o = (subject: string, property: string, object: string): SampleFact => ({ subject, property, object });
const d = (subject: string, property: string, object: string, datatype: Datatype): SampleFact => ({
  subject,
  property,
  object,
  datatype,
});

export const SAMPLE_FACTS: readonly SampleFact[] = [
  d('M01', 'hasName', 'Deniz', 'xsd:string'),
  d('M01', 'hasAge', '34', 'xsd:int'),
  d('M01', 'hasEmail', 'deniz@example.org', 'xsd:string'),
  o('M01', 'likesGenre', 'History'),
  o('M01', 'hasLoan', 'Loan1'),
  d('M02', 'hasName', 'Sam', 'xsd:string'),
  d('M02', 'hasAge', '12', 'xsd:int'),
  o('M02', 'likesGenre', 'SciFi'),
  o('M02', 'hasLoan', 'Loan2'),
  d('M03', 'hasName', 'Lena', 'xsd:string'),
  d('M03', 'hasAge', '19', 'xsd:int'),
  o('M03', 'likesGenre', 'Cooking'),
  o('M03', 'hasLoan', 'Loan3'),
  d('M04', 'hasName', 'Omar', 'xsd:string'),
  d('M04', 'hasAge', '67', 'xsd:int'),
  o('M04', 'likesGenre', 'SciFi'),
  d('L_Staff1', 'hasName', 'Ada', 'xsd:string'),
  d('B01', 'hasTitle', 'A Short History of Maps', 'xsd:string'),
  d('B01', 'hasPages', '540', 'xsd:int'),
  o('B01', 'hasGenre', 'History'),
  d('B02', 'hasTitle', 'Stars Beyond the Gate', 'xsd:string'),
  d('B02', 'hasPages', '320', 'xsd:int'),
  o('B02', 'hasGenre', 'SciFi'),
  d('B03', 'hasTitle', 'Soup for Every Season', 'xsd:string'),
  d('B03', 'hasPages', '180', 'xsd:int'),
  o('B03', 'hasGenre', 'Cooking'),
  d('D01', 'hasTitle', 'Robots at Home', 'xsd:string'),
  o('D01', 'hasGenre', 'SciFi'),
  o('Loan1', 'loanOf', 'B01'),
  d('Loan1', 'dueDate', '2026-11-01', 'xsd:date'),
  d('Loan1', 'returnDate', '2026-11-09', 'xsd:date'),
  d('Loan1', 'daysLate', '8', 'xsd:int'),
  d('Loan1', 'finePerDay', '0.5', 'xsd:double'),
  o('Loan2', 'loanOf', 'B02'),
  d('Loan2', 'dueDate', '2026-11-10', 'xsd:date'),
  d('Loan2', 'returnDate', '2026-11-08', 'xsd:date'),
  d('Loan2', 'daysLate', '0', 'xsd:int'),
  d('Loan2', 'finePerDay', '0.5', 'xsd:double'),
  o('Loan3', 'loanOf', 'D01'),
  d('Loan3', 'dueDate', '2026-11-20', 'xsd:date'),
  d('Loan3', 'returnDate', '2026-11-23', 'xsd:date'),
  d('Loan3', 'daysLate', '3', 'xsd:int'),
  d('Loan3', 'finePerDay', '1.0', 'xsd:double'),
];

export const SAMPLE_VOCABULARY: Vocabulary = {
  title: 'Library (sample)',
  ontologyIri: SAMPLE_IRI,
  namespace: SAMPLE_NS,
  prefixes: {
    '': SAMPLE_NS,
    owl: 'http://www.w3.org/2002/07/owl#',
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
  },
  classes: SAMPLE_CLASSES,
  objectProps: SAMPLE_OBJECT_PROPS,
  dataProps: SAMPLE_DATA_PROPS,
  individuals: SAMPLE_INDIVIDUALS,
  source: 'sample',
};
