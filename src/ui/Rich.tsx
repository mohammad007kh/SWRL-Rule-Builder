import type { ComponentChildren } from 'preact';
import { splitIsolates } from '../i18n/code';

/**
 * Catalog text on the page. Isolated tokens (LRI ... PDI) and `backtick` tokens become left-to-right
 * <bdi>/<code>, so ?m, swrlb:add or file.owl never get scrambled in Persian or Arabic text.
 * **bold**, *italic* and [[key]] are the only other marks; a Latin parenthetical such as "(Object properties)"
 * is isolated too, so its brackets stay paired in right-to-left text. No HTML is ever parsed.
 */
const MARK = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[\[[^\]]+\]\]|\([A-Za-z][^()؀-ۿ]*\))/;

function marks(text: string, prefix: string): ComponentChildren[] {
  return text.split(MARK).map((part, i) => {
    const key = `${prefix}-${i}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={key} dir="ltr">{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 3) return <b key={key}>{part.slice(2, -2)}</b>;
    if (part.startsWith('[[') && part.endsWith(']]')) return <kbd key={key} dir="ltr">{part.slice(2, -2)}</kbd>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <i key={key}>{part.slice(1, -1)}</i>;
    if (part.startsWith('(') && part.endsWith(')') && part.length > 2) return <bdi key={key} dir="ltr">{part}</bdi>;
    return part;
  });
}

export function Rich({ text }: { text: string }) {
  return (
    <>
      {splitIsolates(text).map((s, i) =>
        s.code ? <bdi key={i} dir="ltr">{s.text}</bdi> : marks(s.text, String(i)),
      )}
    </>
  );
}
