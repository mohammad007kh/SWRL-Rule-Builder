// First screen: most students come to load their own ontology, so offer that first, with the sample as the
// other road in. Shown on page load while the sample ontology is in use (see App).

import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/context';
import { Rich } from './Rich';

export interface WelcomeProps {
  /** Opens the same file picker as the header's "Load .owl file" button. */
  readonly onLoad: () => void;
  /** "Train with the sample": the sample is already loaded, so this only closes (and is remembered). */
  readonly onSample: () => void;
  /** ✕ or Esc: close for now; the welcome comes back on the next visit. */
  readonly onClose: () => void;
}

export function Welcome({ onLoad, onSample, onClose }: WelcomeProps) {
  const { t } = useI18n();
  const w = t.welcome;
  const dialog = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  // Which button closed the dialog; the native close event fires the same way for all of them (and Esc).
  const choice = useRef<'load' | 'sample' | 'close'>('close');

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    primary.current?.focus();
  }, []);

  const closeWith = (c: 'load' | 'sample'): void => {
    choice.current = c;
    // The file picker must open inside the click itself, or browsers block it.
    if (c === 'load') onLoad();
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
      <div class="welcome-actions">
        <button type="button" class="primary" ref={primary} onClick={() => closeWith('load')}>
          <Rich text={w.load} />
        </button>
        <button type="button" onClick={() => closeWith('sample')}>
          <Rich text={w.sample} />
        </button>
      </div>
      <p class="welcome-hint"><Rich text={w.hint} /></p>
    </dialog>
  );
}
