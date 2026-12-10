// The shape every language catalog must have. It is derived from the English catalog (en.ts):
// the same keys, and the same parameters for every function, so a missing key, an extra key
// or a wrong parameter is a TypeScript error (`satisfies Catalog` in each catalog file).

import type { CheckKey, CheckParams } from '../model/validate';
import type { Code } from './code';
import type { en } from './en';
import type { Plural } from './plural';

export type Lang = 'en' | 'tr' | 'fa' | 'ar';

/** Check parameters as the catalog receives them: tokens isolated, lists already joined in the reader's language. */
export type Iso<P> = {
  readonly [K in keyof P]: P[K] extends string ? Code : P[K] extends readonly string[] ? Code : P[K];
};

type Entry<P> = string | ((p: Iso<P>) => string);

export type CheckCatalog = {
  readonly [K in CheckKey]: { readonly text: Entry<CheckParams[K]>; readonly fix: Entry<CheckParams[K]> };
};

type Widen<T> = T extends Plural
  ? Plural
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends string
      ? string
      : T extends readonly string[]
        ? readonly string[]
        : { readonly [K in keyof T]: Widen<T[K]> };

export type Catalog = Widen<typeof en>;
