// Plural forms for counted nouns. Each language lists the forms of Intl.PluralRules for its locale
// (Arabic: zero, one, two, few, many, other; Persian and Turkish: one, other). "#" is the number.

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export type PluralForms = Readonly<Partial<Record<PluralCategory, string>>> & { readonly other: string };

export interface Plural {
  readonly plural: PluralForms;
}

export function plural(forms: PluralForms): Plural {
  return { plural: forms };
}

export function isPlural(value: unknown): value is Plural {
  return typeof value === 'object' && value !== null && 'plural' in value;
}
