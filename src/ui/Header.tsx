import { useRef, useState } from 'preact/hooks';
import { readOwl } from '../model/owlReader';
import { sampleRdfXml } from '../model/sampleOwl';
import { SAMPLE_VOCABULARY } from '../model/sample';
import type { Vocabulary } from '../model/types';
import type { Action, Theme } from '../state/store';

interface HeaderProps {
  vocab: Vocabulary;
  theme: Theme;
  dispatch: (a: Action) => void;
  onHelp: () => void;
  onNotice: (text: string, kind: 'ok' | 'error') => void;
}

const MAX_BYTES = 20 * 1024 * 1024;

export function download(fileName: string, text: string, type = 'application/rdf+xml'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Header({ vocab, theme, dispatch, onHelp, onNotice }: HeaderProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      onNotice('This file is larger than 20 MB. Use a smaller ontology.', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = readOwl(await file.text(), file.name);
      if (!result.ok) {
        onNotice(result.error, 'error');
        return;
      }
      const v = result.vocab;
      dispatch({ type: 'setVocab', vocab: v });
      const rules = v.rulesInFile ? ` It has ${v.rulesInFile} SWRL rule(s); they stay in your file and are not shown here.` : '';
      onNotice(
        `Loaded ${file.name} (${v.format}): ${v.classes.length} classes, ${v.objectProps.length} object properties, ${v.dataProps.length} data properties, ${v.individuals.length} individuals.${rules}`,
        'ok',
      );
    } catch {
      onNotice('The file could not be read.', 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

  return (
    <header class="topbar">
      <div class="brand">
        <span class="logo" aria-hidden="true">⟹</span>
        <div>
          <h1>SWRL Rule Builder</h1>
          <p class="onto" title={vocab.namespace}>
            {vocab.source === 'sample' ? 'Sample: Library' : vocab.fileName} · <code>{vocab.namespace}</code>
          </p>
        </div>
      </div>
      <div class="actions">
        <input
          ref={fileRef}
          type="file"
          accept=".owl,.rdf,.owx,.xml"
          class="sr-only"
          id="owl-file"
          onChange={(e) => onFile((e.target as HTMLInputElement).files?.[0])}
        />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Reading…' : 'Load .owl file'}
        </button>
        {vocab.source === 'file' && (
          <button type="button" onClick={() => dispatch({ type: 'setVocab', vocab: SAMPLE_VOCABULARY })}>Use sample</button>
        )}
        <button type="button" title="Open this file in Protégé, then paste your rules into SWRLTab" onClick={() => download('library.owl', sampleRdfXml())}>
          Download sample .owl
        </button>
        <button type="button" onClick={onHelp}>Help</button>
        <button type="button" aria-label={`Theme: ${theme}. Change theme`} onClick={() => dispatch({ type: 'setTheme', theme: nextTheme[theme] })}>
          {theme === 'dark' ? '☾ Dark' : theme === 'light' ? '☀ Light' : '◐ System'}
        </button>
      </div>
    </header>
  );
}
