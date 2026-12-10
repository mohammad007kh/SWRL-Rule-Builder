import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { Rich } from './Rich';

interface HelpProps {
  onClose: () => void;
  onReset: () => void;
}

interface SectionProps {
  title: string;
  open?: boolean;
  children: ComponentChildren;
}

/** One help topic. Closed topics keep the dialog short; the student opens what they need. */
function Section({ title, open = false, children }: SectionProps) {
  return (
    <details class="help-section" open={open}>
      <summary><Rich text={title} /></summary>
      <div class="help-text">{children}</div>
    </details>
  );
}

export function Help({ onClose, onReset }: HelpProps) {
  const { t } = useI18n();
  const h = t.help;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // Start at the top: focus the title, not the last button in the dialog.
    heading.current?.focus();
  }, []);

  const close = (): void => dialog.current?.close();
  const paras = (list: readonly string[]) => list.map((x, i) => <p key={i}><Rich text={x} /></p>);
  const items = (list: readonly string[]) => list.map((x, i) => <li key={i}><Rich text={x} /></li>);

  return (
    <dialog ref={dialog} class="help" aria-labelledby="help-title" onClose={onClose}>
      <header class="help-head">
        <h2 id="help-title" ref={heading} tabIndex={-1}>{h.title}</h2>
        <button type="button" class="help-close" aria-label={h.close} onClick={close}>✕</button>
      </header>
      <div class="help-body">
        <Section title={h.s1Title} open>{paras(h.s1)}</Section>

        <Section title={h.s2Title} open>
          <ol>{items(h.s2Steps)}</ol>
          <p><Rich text={h.s2After} /></p>
        </Section>

        <Section title={h.s3Title}>
          <ul>{items(h.s3)}</ul>
          <table>
            <tbody>
              {EXAMPLES.map((ex, i) => (
                <tr key={ex}>
                  <td><Rich text={h.s3Table[i] ?? ''} /></td>
                  <td><code dir="ltr">{ex}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p><Rich text={h.s3After} /></p>
        </Section>

        <Section title={h.s4Title}>
          <p><Rich text={h.s4Intro} /></p>
          <ul>{items(h.s4)}</ul>
          <p><Rich text={h.s4After} /></p>
        </Section>

        <Section title={h.s5Title}>
          <ul>{items(h.s5)}</ul>
        </Section>

        <Section title={h.s6Title}>
          <ul>{items(h.s6)}</ul>
        </Section>

        <Section title={h.s7Title}>
          <p><Rich text={h.s7Protege} /></p>
          <ol>{items(h.s7ProtegeSteps)}</ol>
          <p><Rich text={h.s7Java} /></p>
          <ul>{items(h.s7JavaItems)}</ul>
        </Section>

        <Section title={h.s8Title}>
          <ul>{items(h.s8)}</ul>
          <div class="danger-zone">
            <p><Rich text={h.s8Danger} /></p>
            <button
              type="button"
              class="danger"
              onClick={() => {
                if (window.confirm(plain(h.s8Confirm))) onReset();
              }}
            >
              {h.s8Clear}
            </button>
          </div>
        </Section>

        <Section title={h.s9Title}>
          <table>
            <tbody>
              {h.s9Keys.map((k, i) => (
                <tr key={i}>
                  <td class="nowrap"><Rich text={k} /></td>
                  <td><Rich text={h.s9Actions[i] ?? ''} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title={h.aboutTitle}>{paras(h.about)}</Section>
      </div>
    </dialog>
  );
}

/** The code column of the atom table in section 3; never translated. */
const EXAMPLES = [
  'Member(?m)',
  'likesGenre(?m, SciFi)',
  'hasAge(?m, ?a)',
  'swrlb:greaterThanOrEqual(?a, 18)',
  'differentFrom(?b1, ?b2)',
] as const;
