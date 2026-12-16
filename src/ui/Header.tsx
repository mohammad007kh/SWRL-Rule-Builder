import { useRef, useState } from 'preact/hooks';
import { readOwl } from '../model/owlReader';
import { sampleRdfXml } from '../model/sampleOwl';
import { exampleRules } from '../model/ruleOps';
import { SAMPLE_VOCABULARY } from '../model/sample';
import type { Vocabulary } from '../model/types';
import type { Action, Theme } from '../state/store';
import { Menu, type MenuItem } from './Menu';
import { code, plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { type I18n, type Lang, LANGS } from '../i18n/i18n';
import type { NoticeText } from './App';
import { Rich } from './Rich';

interface HeaderProps {
  vocab: Vocabulary;
  theme: Theme;
  /** Phones: a short header; the file and theme actions move into a "⋯" menu. */
  compact: boolean;
  lang: Lang;
  onLang: (lang: Lang) => void;
  dispatch: (a: Action) => void;
  onHelp: () => void;
  onNotice: (text: NoticeText, kind: 'ok' | 'error') => void;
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

/** Opens the header's own file picker, so every "load" button goes through the same checks. */
export function openOwlFilePicker(): void {
  document.getElementById('owl-file')?.click();
}

/** The message shown after a file is loaded. keptRules: the file has no rules and the current ones stay. */
export function loadNotice(fileName: string, v: Vocabulary, imported: number, skipped: number, keptRules: boolean): NoticeText {
  return (i: I18n): string => {
    const c = i.t.counts;
    const counts = i.list(
      [
        i.count(c.classes, v.classes.length),
        i.count(c.objectProps, v.objectProps.length),
        i.count(c.dataProps, v.dataProps.length),
        i.count(c.individuals, v.individuals.length),
      ],
      'unit',
    );
    const mode = imported > 0 ? 'imported' : keptRules ? 'kept' : 'empty';
    const parts = [i.t.notice.loaded(code(fileName), code(v.format ?? ''), counts, mode, i.count(c.swrlRules, imported))];
    if (skipped > 0) parts.push(i.t.notice.skipped(i.count(c.rules, skipped)));
    if (imported > 0 || skipped > 0) parts.push(i.t.notice.writeBack);
    return parts.join(' ');
  };
}

export function Header({ vocab, theme, compact, lang, onLang, dispatch, onHelp, onNotice, confirmReplace }: HeaderProps) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      onNotice((i) => i.t.notice.tooBig, 'error');
      return;
    }
    setBusy(true);
    try {
      const result = readOwl(await file.text(), file.name);
      if (!result.ok) {
        const error = result.error;
        onNotice((i) => i.t.notice.readError[error], 'error');
        return;
      }
      const keptRules = result.rules.length === 0 && vocab.source === 'file';
      if (!keptRules && !confirmReplace()) {
        onNotice((i) => i.t.notice.nothingChanged, 'ok');
        return;
      }
      dispatch({ type: 'loadOntology', vocab: result.vocab, rules: result.rules });
      onNotice(loadNotice(file.name, result.vocab, result.rules.length, result.skippedRules, keptRules), 'ok');
    } catch {
      onNotice((i) => i.t.notice.unreadable, 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const openFile = (): void => fileRef.current?.click();
  const useSample = (): void => {
    if (!confirmReplace()) return;
    dispatch({ type: 'loadOntology', vocab: SAMPLE_VOCABULARY, rules: exampleRules() });
    onNotice((i) => i.t.notice.sampleRestored, 'ok');
  };
  const downloadSample = (): void => download('library.owl', sampleRdfXml());
  const cycleTheme = (): void => dispatch({ type: 'setTheme', theme: nextTheme[theme] });

  const menuItems: MenuItem[] = [
    { id: 'load', label: busy ? t.header.reading : t.header.load, onSelect: openFile, disabled: busy },
    ...(vocab.source === 'file' ? [{ id: 'sample', label: t.header.useSample, onSelect: useSample }] : []),
    { id: 'download', label: t.header.downloadSample, onSelect: downloadSample },
    { id: 'theme', label: t.header.theme[theme], onSelect: cycleTheme },
    ...LANGS.map((l, n): MenuItem => ({
      id: `lang-${l.id}`,
      label: l.name,
      lang: l.id,
      checked: l.id === lang,
      group: n === 0 ? t.language.label : undefined,
      onSelect: () => onLang(l.id),
    })),
  ];
  const langSelect = (
    <label class="lang-pick">
      <span class="sr-only">{t.language.label}</span>
      <span aria-hidden="true" class="lang-icon">🌐</span>
      <select value={lang} aria-label={t.language.label} onChange={(e) => onLang((e.target as HTMLSelectElement).value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id} lang={l.id} dir={l.dir}>{l.name}</option>
        ))}
      </select>
    </label>
  );

  return (
    <header class={`topbar ${compact ? 'compact' : ''}`}>
      <div class="brand">
        <span class="logo" aria-hidden="true">⟹</span>
        <div>
          <h1>{t.app.title}</h1>
          <p class="onto" title={vocab.namespace}>
            {vocab.source === 'sample' ? t.header.sampleName : <bdi dir="ltr">{vocab.fileName}</bdi>} · <code dir="ltr">{vocab.namespace}</code>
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
        {compact ? (
          <>
            <button type="button" onClick={onHelp}>{t.header.help}</button>
            <Menu label={t.header.more} items={menuItems} class="header-more" />
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={openFile}>
              <Rich text={busy ? t.header.reading : t.header.load} />
            </button>
            {vocab.source === 'file' && (
              <button type="button" title={plain(t.header.useSampleTitle)} onClick={useSample}>
                {t.header.useSample}
              </button>
            )}
            <button type="button" title={plain(t.header.downloadTitle)} onClick={downloadSample}>
              <Rich text={t.header.downloadSample} />
            </button>
            <button type="button" onClick={onHelp}>{t.header.help}</button>
            <button type="button" aria-label={t.header.themeLabel[theme]} onClick={cycleTheme}>
              {t.header.themeShort[theme]}
            </button>
            {langSelect}
          </>
        )}
      </div>
    </header>
  );
}
