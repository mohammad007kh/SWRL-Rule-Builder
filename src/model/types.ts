// Core data types. No UI code here.

export const XSD = 'http://www.w3.org/2001/XMLSchema#';
export const SWRLB = 'http://www.w3.org/2003/11/swrlb#';

/** Datatypes a student can pick for a typed literal. */
export const DATATYPES = [
  'xsd:int',
  'xsd:integer',
  'xsd:double',
  'xsd:decimal',
  'xsd:float',
  'xsd:string',
  'xsd:boolean',
  'xsd:date',
  'xsd:dateTime',
] as const;
export type Datatype = (typeof DATATYPES)[number];

export interface Entity {
  /** Full IRI. */
  readonly iri: string;
  /** Name shown in the palette and written in SWRL text (short or prefixed). */
  readonly name: string;
  readonly label?: string;
  readonly comment?: string;
}

export interface OntClass extends Entity {
  readonly parents: readonly string[]; // names of direct super classes
}

export interface ObjectProp extends Entity {
  readonly domain?: string; // class name
  readonly range?: string; // class name
}

export interface DataProp extends Entity {
  readonly domain?: string; // class name
  readonly range?: string; // prefixed datatype, e.g. xsd:int
  /** True when the range was not declared and was guessed from the data. */
  readonly rangeGuessed?: boolean;
}

export interface Individual extends Entity {
  readonly types: readonly string[]; // class names
}

export interface Vocabulary {
  readonly title: string;
  readonly ontologyIri: string;
  /** Namespace of short names, e.g. http://example.org/library# */
  readonly namespace: string;
  readonly prefixes: Readonly<Record<string, string>>;
  readonly classes: readonly OntClass[];
  readonly objectProps: readonly ObjectProp[];
  readonly dataProps: readonly DataProp[];
  readonly individuals: readonly Individual[];
  readonly source: 'sample' | 'file';
  readonly fileName?: string;
  /** Format the file was read from. */
  readonly format?: 'RDF/XML' | 'OWL/XML';
  /** Number of SWRL rules found in the file (readOwl also returns them as editable rules). */
  readonly rulesInFile?: number;
}

export type Arg =
  | { readonly kind: 'empty' }
  | { readonly kind: 'var'; readonly name: string } // without the leading '?'
  | { readonly kind: 'ind'; readonly name: string }
  | { readonly kind: 'lit'; readonly value: string; readonly datatype: Datatype };

export type AtomKind = 'class' | 'object' | 'data' | 'builtin' | 'same' | 'different';

export interface Atom {
  readonly id: string;
  readonly kind: AtomKind;
  /** Class / property name, or built-in local name (e.g. greaterThan). Empty for same/different. */
  readonly predicate: string;
  readonly args: readonly Arg[];
}

export type Zone = 'body' | 'head';

export interface Rule {
  readonly id: string;
  readonly name: string;
  readonly comment: string;
  readonly enabled: boolean;
  readonly body: readonly Atom[];
  readonly head: readonly Atom[];
}

/** An item in the palette, as dragged into a zone. */
export interface PaletteItem {
  readonly kind: AtomKind;
  readonly predicate: string;
}

export const EMPTY: Arg = { kind: 'empty' };
