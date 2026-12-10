// Tokens that are never translated (SWRL, Java, ontology names, variables, file names, error codes).
// A Code is a token wrapped in Unicode isolates (LRI U+2066 ... PDI U+2069), so it stays left-to-right
// and in one piece inside Persian or Arabic text. Catalog functions receive Code values that are
// already isolated, so translators never type control characters.
//
// Catalog strings may also mark tokens with backticks (`?m`, `.owl`): the UI shows them as <code dir="ltr">,
// and plain() turns them into isolated text for title, aria-label and confirm().

declare const CODE: unique symbol;
export type Code = string & { readonly [CODE]: true };

export const LRI = '⁦';
export const PDI = '⁩';

/** One never-translated token, isolated. Isolate each token separately, never a whole sentence. */
export function code(token: string): Code {
  return `${LRI}${token}${PDI}` as Code;
}

const ISOLATES = /[⁦-⁩]/g;

/** The text without isolate marks (tests, comparisons, English-only word checks). */
export function stripIsolates(text: string): string {
  return text.replace(ISOLATES, '');
}

export interface Segment {
  readonly text: string;
  /** true: an isolated never-translated token. */
  readonly code: boolean;
}

/** Splits a string into plain text and isolated tokens (LRI ... PDI). */
export function splitIsolates(text: string): Segment[] {
  const out: Segment[] = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf(LRI, i);
    if (start < 0) {
      out.push({ text: text.slice(i), code: false });
      break;
    }
    if (start > i) out.push({ text: text.slice(i, start), code: false });
    const end = text.indexOf(PDI, start + 1);
    const stop = end < 0 ? text.length : end;
    out.push({ text: text.slice(start + 1, stop), code: true });
    i = stop + 1;
  }
  return out.filter((s) => s.text !== '' || s.code);
}

/**
 * Text for places that cannot hold markup (title, aria-label, confirm(), document.title):
 * `token` becomes an isolated token, **bold** and *italic* marks and [[key]] marks are dropped.
 */
export function plain(text: string): string {
  return splitIsolates(text)
    .map((s) =>
      s.code
        ? code(s.text)
        : s.text
            .replace(/`([^`]+)`/g, (_all, t: string) => code(t))
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1$2')
            .replace(/\[\[([^\]]+)\]\]/g, '$1'),
    )
    .join('');
}
