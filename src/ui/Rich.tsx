import type { ComponentChildren } from 'preact';
import { splitIsolates } from '../i18n/code';

/**
 * Catalog text on the page. Isolated tokens (LRI ... PDI) and `backtick` tokens become left-to-right
 * <bdi>/<code>, so ?m, swrlb:add or file.owl never get scrambled in Persian or Arabic text.
 * **bold**, *italic* and [[key]] are the only other marks; a Latin parenthetical such as "(Object properties)"
 * is isolated too, so its brackets stay paired in right-to-left text. No HTML is ever parsed.
 */
const INLINE = '`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*\\s][^*]*\\*|\\[\\[[^\\]]+\\]\\]';
const MARK = new RegExp(`(${INLINE}|\\([A-Za-z][^()؀-ۿ]*\\))`);
/** Inside a bracketed phrase: the same marks, without starting another bracketed phrase. */
const MARK_INNER = new RegExp(`(${INLINE})`);

function marks(text: string, prefix: string, inner = false): ComponentChildren[] {
  return text.split(inner ? MARK_INNER : MARK).map((part, i) => {
    const key = `${prefix}-${i}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={key} dir="ltr">{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 3) return <b key={key}>{part.slice(2, -2)}</b>;
    if (part.startsWith('[[') && part.endsWith(']]')) return <kbd key={key} dir="ltr">{part.slice(2, -2)}</kbd>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <i key={key}>{part.slice(1, -1)}</i>;
    // The phrase stays one left-to-right piece, but **bold** or `code` inside it still work.
    if (!inner && part.startsWith('(') && part.endsWith(')') && part.length > 2) return <bdi key={key} dir="ltr">{marks(part, key, true)}</bdi>;
    return part;
  });
}

/** "(Object properties, OTP)" style English glosses: kept together left-to-right, brackets included. */
const LATIN_GLOSS = /(\([^()]*[A-Za-z][^()]*\))/;
const RTL_CHARS = /[\u0590-\u08FF]/;

/** In right-to-left text, an English gloss in brackets is isolated, or its brackets and a following count get scrambled. */
function withGlosses(text: string, key: string) {
  if (!RTL_CHARS.test(text)) return marks(text, key);
  return text.split(LATIN_GLOSS).map((part, j) =>
    LATIN_GLOSS.test(part) && !RTL_CHARS.test(part) ? (
      <bdi key={`${key}-${j}`} dir="ltr">{part}</bdi>
    ) : (
      marks(part, `${key}-${j}`)
    ),
  );
}

export function Rich({ text }: { text: string }) {
  return (
    <>
      {splitIsolates(text).map((s, i) =>
        s.code ? <bdi key={i} dir="ltr">{s.text}</bdi> : withGlosses(s.text, String(i)),
      )}
    </>
  );
}
