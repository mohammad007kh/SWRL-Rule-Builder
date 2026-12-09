import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { exampleRules } from '../model/ruleOps';
import type { Atom, PaletteItem, Rule } from '../model/types';
import { type Message, validateRule } from '../model/validate';
import { clearSaved, loadState, reducer, saveState } from '../state/store';
import { Header } from './Header';
import { Help } from './Help';
import { OutputPanel } from './OutputPanel';
import { Palette } from './Palette';
import { RuleEditor } from './RuleEditor';
import { RuleList, type SaveStatus } from './RuleList';

type Panel = 'palette' | 'editor' | 'output';
interface Notice {
  readonly text: string;
  readonly kind: 'ok' | 'error';
}

const WIDE = '(min-width: 1101px)';

/** True when all three columns fit side by side; below that the panels are tabs. */
function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window === 'undefined' || !window.matchMedia || window.matchMedia(WIDE).matches);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(WIDE);
    const on = (): void => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [help, setHelp] = useState(false);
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
  const wide = useWide();
  const hidePalette = wide && collapsed.palette;
  const hideOutput = wide && collapsed.output;
  const toggle = (side: 'palette' | 'output'): void => {
    const next = { ...collapsed, [side]: !collapsed[side] };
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

  const onAdd = (item: PaletteItem): void => {
    if (!rule) {
      dispatch({ type: 'newRule' });
    }
    dispatch({ type: 'addItem', item });
    setPanel('editor');
  };

  const panels: [Panel, string][] = [
    ['palette', 'Palette'],
    ['editor', 'Rules'],
    ['output', 'Output'],
  ];

  return (
    <div class="app" data-panel={panel}>
      <a class="skip" href="#editor">Skip to the rule editor</a>
      <Header vocab={state.vocab} theme={state.theme} dispatch={dispatch} onHelp={() => setHelp(true)} onNotice={(text, kind) => setNotice({ text, kind })} confirmReplace={() => confirmReplace(state.rules)} />
      {notice && (
        <div class={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" class="mini" aria-label="Close message" onClick={() => setNotice(null)}>✕</button>
        </div>
      )}
      <nav class="panel-tabs" aria-label="Panels">
        {panels.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={panel === id} class={panel === id ? 'on' : ''} onClick={() => setPanel(id)}>
            {label}
          </button>
        ))}
      </nav>
      <main class={`layout ${hidePalette ? 'no-palette' : ''} ${hideOutput ? 'no-output' : ''}`}>
        <div class="col col-palette">
          {hidePalette ? (
            <button type="button" class="rail" aria-label="Show the palette" aria-expanded="false" title="Show the palette" onClick={() => toggle('palette')}>
              <span aria-hidden="true">»</span>
              <span class="rail-label">Palette</span>
            </button>
          ) : (
            <Palette vocab={state.vocab} onAdd={onAdd} onCollapse={() => toggle('palette')} />
          )}
        </div>
        <div class="col col-center" id="editor">
          <RuleList rules={state.rules} selectedId={state.selectedId} messages={messages} saveStatus={saveStatus} dispatch={dispatch} />
          {rule ? (
            <RuleEditor rule={rule} vocab={state.vocab} messages={messages.get(rule.id) ?? []} activeZone={state.activeZone} hoverAtom={hoverAtom} onHover={setHoverAtom} dispatch={dispatch} />
          ) : (
            <p class="muted pad">No rule selected. Click + New to start.</p>
          )}
        </div>
        <div class="col col-output">
          {hideOutput ? (
            <button type="button" class="rail" aria-label="Show the output panel" aria-expanded="false" title="Show diagram and code" onClick={() => toggle('output')}>
              <span aria-hidden="true">«</span>
              <span class="rail-label">Diagram · Code</span>
            </button>
          ) : (
            <OutputPanel rule={rule} rules={state.rules} vocab={state.vocab} messages={messages} hoverAtom={hoverAtom} onHover={setHoverAtom} onCollapse={() => toggle('output')} />
          )}
        </div>
      </main>
      {help && (
        <Help
          onClose={() => setHelp(false)}
          onReset={() => {
            clearSaved();
            dispatch({ type: 'reset' });
            setHelp(false);
            setNotice({ text: 'Your data in this browser was deleted.', kind: 'ok' });
          }}
        />
      )}
    </div>
  );
}

/** The rules without their ids, to compare with the example rules. */
function ruleShape(rules: readonly Rule[]): string {
  const noIds = (atoms: readonly Atom[]) => atoms.map(({ id: _id, ...rest }) => rest);
  return JSON.stringify(rules.map((r) => ({ name: r.name, comment: r.comment, enabled: r.enabled, body: noIds(r.body), head: noIds(r.head) })));
}

/** Asks before replacing rules the student has made or changed. The example rules are replaced without asking. */
function confirmReplace(rules: readonly Rule[]): boolean {
  const isEmpty = rules.every((r) => r.body.length === 0 && r.head.length === 0);
  if (isEmpty || ruleShape(rules) === ruleShape(exampleRules())) return true;
  return window.confirm(
    `This replaces your ${rules.length} rule(s) in the list. They are not saved anywhere else.\n\nCopy them from the Protégé tab first if you want to keep them. Replace them now?`,
  );
}

