import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { exampleRules, newId } from '../model/ruleOps';
import type { Atom, PaletteItem, Rule } from '../model/types';
import { type Message, validateRule } from '../model/validate';
import { clearSaved, loadState, reducer, saveState } from '../state/store';
import { Header, openOwlFilePicker } from './Header';
import { Help } from './Help';
import { OutputPanel } from './OutputPanel';
import { Palette } from './Palette';
import { RuleEditor } from './RuleEditor';
import { RuleList, type SaveStatus } from './RuleList';
import { MID, NARROW, useMedia, WIDE } from './media';
import { reducedMotion } from './motion';
import { code, plain } from '../i18n/code';
import { I18nContext } from '../i18n/context';
import { applyDocumentLang, detectLang, type I18n, type Lang, makeI18n, saveLang } from '../i18n/i18n';
import { Rich } from './Rich';
import { usePref } from './prefs';
import { Welcome } from './Welcome';

type Panel = 'palette' | 'editor' | 'output';
/** Notices are rendered in the current language, so they follow a language switch. */
export type NoticeText = (i: I18n) => string;
interface Notice {
  readonly text: NoticeText;
  readonly kind: 'ok' | 'error';
}
interface Toast {
  readonly label: string;
  readonly zone: 'body' | 'head';
  readonly atomId: string;
}

const TOAST_MS = 6000;
const FLASH_MS = 1200;

/** Scrolls the new card into view and flashes it, so a tap in the palette has a visible result. */
function showCard(atomId: string): void {
  const el = document.querySelector<HTMLElement>(`[data-atom-id="${atomId}"]`);
  if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), FLASH_MS);
}

export function App() {
  const [lang, setLang] = useState<Lang>(detectLang);
  const i18n = useMemo(() => makeI18n(lang), [lang]);
  const { t } = i18n;
  useEffect(() => applyDocumentLang(i18n), [i18n]);
  const changeLang = (next: Lang): void => {
    saveLang(next);
    setLang(next);
  };
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [help, setHelp] = useState(false);
  // Welcome on load while the sample is in use, unless the student once chose to train with the sample.
  const [trainsWithSample, setTrainsWithSample] = usePref('welcome-sample', false);
  const [welcome, setWelcome] = useState(() => state.vocab.source !== 'file' && !trainsWithSample);
  // The welcome closes only when a file has really loaded (the ontology changed), not when the picker opens.
  const startVocab = useRef(state.vocab);
  useEffect(() => {
    if (welcome && state.vocab !== startVocab.current) setWelcome(false);
  }, [state.vocab, welcome]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [panel, setPanel] = useState<Panel>('editor');
  const [hoverAtom, setHoverAtom] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<{ palette: boolean; output: boolean }>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('swrl-rule-builder:panels') ?? '{}') as unknown;
      const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      return { palette: o.palette === true, output: o.output === true };
    } catch {
      return { palette: false, output: false };
    }
  });
  const wide = useMedia(WIDE);
  const mid = useMedia(MID);
  const narrow = useMedia(NARROW);
  // 1024-1100 px: the palette starts as a rail so the editor and the output both fit. Not remembered.
  const [midPalette, setMidPalette] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  // The panel the student just reopened slides in; nothing animates on page load.
  const [entering, setEntering] = useState<'palette' | 'output' | null>(null);
  // Only the panel's own slide-in ends it; animations inside the panel bubble up here too.
  const endEnter = (e: AnimationEvent): void => {
    if (e.animationName === 'panelIn') setEntering(null);
  };
  const hidePalette = wide && (mid ? !midPalette : collapsed.palette);
  const hideOutput = wide && collapsed.output;
  const toggle = (side: 'palette' | 'output'): void => {
    if (side === 'palette' && mid) {
      if (!midPalette) setEntering('palette');
      setMidPalette(!midPalette);
      return;
    }
    const next = { ...collapsed, [side]: !collapsed[side] };
    if (collapsed[side]) setEntering(side);
    setCollapsed(next);
    try {
      localStorage.setItem('swrl-rule-builder:panels', JSON.stringify(next));
    } catch {
      // Storage full or blocked: the panels still work, they just are not remembered.
    }
  };
  const rule = state.rules.find((r) => r.id === state.selectedId);

  // Autosave in this browser, a short time after the last change.
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const latest = useRef(state);
  const firstRender = useRef(true);
  useEffect(() => {
    latest.current = state;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSaveStatus('saving');
    const t = setTimeout(() => setSaveStatus(saveState(state) ? 'saved' : 'failed'), 300);
    return () => clearTimeout(t);
  }, [state]);

  // When the page closes: save at once. Warn only if the browser cannot save (then a refresh loses the work).
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent): void => {
      if (saveState(latest.current)) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  const messages = useMemo(() => {
    const map = new Map<string, readonly Message[]>();
    for (const r of state.rules) map.set(r.id, validateRule(r, state.rules, state.vocab));
    return map;
  }, [state.rules, state.vocab]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  // After the editor shows the new card (the panel may have just switched), bring it into view.
  useEffect(() => {
    if (!flashId) return;
    const frame = requestAnimationFrame(() => showCard(flashId));
    setFlashId(null);
    return () => cancelAnimationFrame(frame);
  }, [flashId]);

  const onAdd = (item: PaletteItem, label: string): void => {
    if (!rule) {
      dispatch({ type: 'newRule' });
    }
    const id = newId('a');
    const zone = rule ? state.activeZone : 'body';
    dispatch({ type: 'addItem', item, id });
    setPanel('editor');
    setFlashId(id);
    setToast({ label, zone, atomId: id });
  };

  // On tablets the palette column is visible next to the rules, so its tab would do nothing.
  const panels: [Panel, string, string][] = [
    ['palette', t.panels.palette, '▦'],
    ['editor', t.panels.editor, '⟹'],
    ['output', t.panels.output, '◇'],
  ];
  const rtl = i18n.dir === 'rtl';
  const zoneName = (z: 'body' | 'head'): string => (z === 'body' ? t.zone.if : t.zone.then);
  const shownPanels = narrow ? panels : panels.filter(([id]) => id !== 'palette');

  return (
    <I18nContext.Provider value={i18n}>
    <div class="app" data-panel={panel}>
      <a class="skip" href="#editor">{t.app.skip}</a>
      <Header vocab={state.vocab} theme={state.theme} compact={narrow} lang={lang} onLang={changeLang} dispatch={dispatch} onHelp={() => setHelp(true)} onNotice={(text, kind) => setNotice({ text, kind })} confirmReplace={() => confirmReplace(state.rules, i18n)} />
      {notice && (
        <div class={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          <span><Rich text={notice.text(i18n)} /></span>
          <button type="button" class="mini" aria-label={t.app.closeMessage} onClick={() => setNotice(null)}>✕</button>
        </div>
      )}
      <nav class="panel-tabs" aria-label={t.panels.nav}>
        {shownPanels.map(([id, label, icon]) => (
          <button key={id} type="button" aria-pressed={panel === id} class={panel === id ? 'on' : ''} onClick={() => setPanel(id)}>
            <span class="tab-icon" aria-hidden="true">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <main class={`layout ${hidePalette ? 'no-palette' : ''} ${hideOutput ? 'no-output' : ''}`}>
        <div class={`col col-palette ${entering === 'palette' ? 'enter' : ''}`} onAnimationEnd={endEnter}>
          {hidePalette ? (
            <button type="button" class="rail" aria-label={t.panels.showPalette} aria-expanded="false" title={t.panels.showPalette} onClick={() => toggle('palette')}>
              <span aria-hidden="true">{rtl ? '«' : '»'}</span>
              <span class="rail-label">{t.panels.palette}</span>
            </button>
          ) : (
            <Palette vocab={state.vocab} onAdd={onAdd} onCollapse={wide ? () => toggle('palette') : undefined} tapZone={narrow ? (rule ? state.activeZone : 'body') : undefined} />
          )}
        </div>
        <div class="col col-center" id="editor">
          <RuleList rules={state.rules} selectedId={state.selectedId} messages={messages} saveStatus={saveStatus} compact={narrow} dispatch={dispatch} />
          {rule ? (
            <RuleEditor rule={rule} vocab={state.vocab} messages={messages.get(rule.id) ?? []} activeZone={state.activeZone} hoverAtom={hoverAtom} onHover={setHoverAtom} compact={narrow}
              onAddFromPalette={narrow ? (zone) => { dispatch({ type: 'setZone', zone }); setPanel('palette'); } : undefined}
              dispatch={dispatch} />
          ) : (
            <p class="muted pad"><Rich text={t.app.noRule} /></p>
          )}
        </div>
        <div class={`col col-output ${entering === 'output' ? 'enter' : ''}`} onAnimationEnd={endEnter}>
          {hideOutput ? (
            <button type="button" class="rail" aria-label={t.panels.showOutput} aria-expanded="false" title={t.panels.showOutputTitle} onClick={() => toggle('output')}>
              <span aria-hidden="true">{rtl ? '»' : '«'}</span>
              <span class="rail-label">{t.panels.railOutput}</span>
            </button>
          ) : (
            <OutputPanel rule={rule} rules={state.rules} vocab={state.vocab} messages={messages} hoverAtom={hoverAtom} onHover={setHoverAtom} onCollapse={wide ? () => toggle('output') : undefined} />
          )}
        </div>
      </main>
      {toast && (
        <div class="toast" role="status">
          <span><Rich text={t.toast.added(code(toast.label), zoneName(toast.zone))} /></span>
          <button
            type="button"
            class="toast-undo"
            onClick={() => {
              dispatch({ type: 'removeAtom', atomId: toast.atomId });
              setToast(null);
            }}
          >
            {t.toast.undo}
          </button>
          <button type="button" class="mini" aria-label={t.toast.close} onClick={() => setToast(null)}>✕</button>
        </div>
      )}
      {welcome && (
        <Welcome
          onLoad={openOwlFilePicker}
          message={notice ? { text: notice.text(i18n), kind: notice.kind } : undefined}
          onSample={() => {
            setTrainsWithSample(true);
            setWelcome(false);
          }}
          onClose={() => setWelcome(false)}
        />
      )}
      {help && (
        <Help
          onClose={() => setHelp(false)}
          onReset={() => {
            clearSaved();
            dispatch({ type: 'reset' });
            setHelp(false);
            setNotice({ text: (i) => i.t.app.dataDeleted, kind: 'ok' });
          }}
        />
      )}
    </div>
    </I18nContext.Provider>
  );
}

/** The rules without their ids, to compare with the example rules. */
function ruleShape(rules: readonly Rule[]): string {
  const noIds = (atoms: readonly Atom[]) => atoms.map(({ id: _id, ...rest }) => rest);
  return JSON.stringify(rules.map((r) => ({ name: r.name, comment: r.comment, enabled: r.enabled, body: noIds(r.body), head: noIds(r.head) })));
}

/** Asks before replacing rules the student has made or changed. The example rules are replaced without asking. */
function confirmReplace(rules: readonly Rule[], i: I18n): boolean {
  const isEmpty = rules.every((r) => r.body.length === 0 && r.head.length === 0);
  if (isEmpty || ruleShape(rules) === ruleShape(exampleRules())) return true;
  return window.confirm(plain(i.t.app.confirmReplace(i.count(i.t.counts.rules, rules.length))));
}

