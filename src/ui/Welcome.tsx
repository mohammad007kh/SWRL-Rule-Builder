// First screen: most students come to load their own ontology, so offer that first, with the sample as the
// other road in. Shown on page load while the sample ontology is in use (see App).

import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/context';
import { Rich } from './Rich';

export interface WelcomeProps {
  /**
   * Opens the same file picker as the header's "Load .owl file" button. The welcome stays open: App closes it
   * once a file has really loaded, so cancelling the picker or a bad file leaves the student here.
   */
  readonly onLoad: () => void;
  /** The latest load message (an error, or "nothing changed"), shown here because the page behind is covered. */
  readonly message?: { readonly text: string; readonly kind: 'ok' | 'error' };
  /** "Train with the sample": the sample is already loaded, so this only closes (and is remembered). */
  readonly onSample: () => void;
  /** ✕ or Esc: close for now; the welcome comes back on the next visit. */
  readonly onClose: () => void;
}

export function Welcome({ onLoad, onSample, onClose, message }: WelcomeProps) {
  const { t } = useI18n();
  const w = t.welcome;
  const dialog = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  // Which button closed the dialog; the native close event fires the same way for all of them (and Esc).
  const choice = useRef<'sample' | 'close'>('close');

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    primary.current?.focus();
  }, []);

  const chooseSample = (): void => {
    choice.current = 'sample';
    dialog.current?.close();
  };
  const onDialogClose = (): void => {
    if (choice.current === 'sample') onSample();
    else onClose();
  };

  return (
    <dialog ref={dialog} class="welcome" aria-labelledby="welcome-title" aria-describedby="welcome-text" onClose={onDialogClose}>
      <button type="button" class="welcome-close" aria-label={w.close} title={w.close} onClick={() => dialog.current?.close()}>✕</button>
      <span class="welcome-logo" aria-hidden="true">⟹</span>
      <h2 id="welcome-title">{w.title}</h2>
      <p id="welcome-text"><Rich text={w.text} /></p>
      {message && (
        <p class={`welcome-message ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          <Rich text={message.text} />
        </p>
      )}
      <div class="welcome-actions">
        <button type="button" class="primary" ref={primary} onClick={onLoad}>
          <Rich text={w.load} />
        </button>
        <button type="button" onClick={chooseSample}>
          <Rich text={w.sample} />
        </button>
      </div>
      <p class="welcome-hint"><Rich text={w.hint} /></p>
    </dialog>
  );
}
