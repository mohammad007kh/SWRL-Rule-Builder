import { useRef, useState } from 'preact/hooks';
import { readOwl } from '../model/owlReader';
import { sampleRdfXml } from '../model/sampleOwl';
import { exampleRules } from '../model/ruleOps';
import { SAMPLE_VOCABULARY } from '../model/sample';
import type { Vocabulary } from '../model/types';
import type { Action, Theme } from '../state/store';

interface HeaderProps {
  vocab: Vocabulary;
  theme: Theme;
  dispatch: (a: Action) => void;
  onHelp: () => void;
  onNotice: (text: string, kind: 'ok' | 'error') => void;
  /** Asks before the current rules are replaced. Returns false when the student says no. */
  confirmReplace: () => boolean;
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

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The message shown after a file is loaded. keptRules: the file has no rules and the current ones stay. */
export function loadNotice(fileName: string, v: Vocabulary, imported: number, skipped: number, keptRules: boolean): string {
  const names = `${plural(v.classes.length, 'class', 'classes')}, ${plural(v.objectProps.length, 'object property', 'object properties')}, ${plural(v.dataProps.length, 'data property', 'data properties')}, ${plural(v.individuals.length, 'individual')}`;
  const rules =
    imported > 0
      ? ` and ${plural(imported, 'SWRL rule')} (now in the rule list; they replace the previous rules).`
      : keptRules
        ? '. The file has no SWRL rules; your current rules are kept.'
        : '. The file has no SWRL rules; the rule list starts with one empty rule.';
  const skippedText = skipped > 0
    ? ` ${plural(skipped, 'rule')} in the file could not be shown here (class expressions or other forms this tool does not edit); they stay in your file.`
    : '';
  const writeBack = imported > 0 || skipped > 0
    ? ' This app does not write rules back into the .owl file: copy them from the Protégé tab into SWRLTab.'
    : '';
  return `Loaded ${fileName} (${v.format}): ${names}${rules}${skippedText}${writeBack}`;
}

export function Header({ vocab, theme, dispatch, onHelp, onNotice, confirmReplace }: HeaderProps) {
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
      const keptRules = result.rules.length === 0 && vocab.source === 'file';
      if (!keptRules && !confirmReplace()) {
        onNotice('Nothing changed: your rules are kept.', 'ok');
        return;
      }
      dispatch({ type: 'loadOntology', vocab: result.vocab, rules: result.rules });
      onNotice(loadNotice(file.name, result.vocab, result.rules.length, result.skippedRules, keptRules), 'ok');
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
          <button
            type="button"
            title="Use the sample library ontology and its example rules again (replaces the current rules)"
            onClick={() => {
              if (!confirmReplace()) return;
              dispatch({ type: 'loadOntology', vocab: SAMPLE_VOCABULARY, rules: exampleRules() });
              onNotice('Sample library ontology and its example rules restored.', 'ok');
            }}
          >
            Use sample
          </button>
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
