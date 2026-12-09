import { useMemo, useState } from 'preact/hooks';
import { javaIdent, owlapiJava, swrlapiJava } from '../model/javaCode';
import { ruleText } from '../model/swrlText';
import type { Rule, Vocabulary } from '../model/types';
import { DICTIONARY_BASE, hasErrors, type Message } from '../model/validate';
import { CopyButton } from './CopyButton';
import { usePref } from './prefs';
import { RuleDiagram } from './RuleDiagram';
import { ScrollFade } from './ScrollFade';
import { T } from './text';

type Tab = 'diagram' | 'swrl' | 'swrlapi' | 'owlapi' | 'checks';

interface OutputPanelProps {
  rule: Rule | undefined;
  rules: readonly Rule[];
  vocab: Vocabulary;
  messages: ReadonlyMap<string, readonly Message[]>;
  hoverAtom: string | null;
  onHover: (atomId: string | null) => void;
  onCollapse?: () => void;
}

function Checks({ msgs }: { msgs: readonly Message[] }) {
  if (msgs.length === 0) return <p class="ok-text">✓ No problems found.</p>;
  return (
    <ul class="msgs">
      {msgs.map((m, i) => (
        <li key={i} class={m.severity}>
          <div>
            <span class="code-tag">{m.code}</span> <span class="sev">{m.severity}</span>
          </div>
          <p>{m.text}</p>
          <p class="fix">{m.fix}</p>
          {m.slug && (
            <a href={`${DICTIONARY_BASE}${m.slug}/`} target="_blank" rel="noopener noreferrer">
              Read more in the course dictionary
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

export function OutputPanel({ rule, rules, vocab, messages, hoverAtom, onHover, onCollapse }: OutputPanelProps) {
  const [tab, setTab] = useState<Tab>('diagram');
  const [scope, setScope] = useState<'one' | 'all'>('all');
  const [wrap, setWrap] = usePref('wrap-code', false);
  const ruleMsgs = rule ? (messages.get(rule.id) ?? []) : [];
  const valid = rules.filter((r) => !hasErrors(messages.get(r.id) ?? []));
  const skipped = rules.length - valid.length;
  const chosen = scope === 'one' ? (rule && valid.includes(rule) ? [rule] : []) : valid;
  const base = vocab.title.replace(/\(.*\)/, '').trim() || 'Ontology';
  const opts = {
    className: `${javaIdent(base.charAt(0).toUpperCase() + base.slice(1))}Rules`,
    fileName: vocab.fileName ?? 'library.owl',
  };
  const java = useMemo(
    () => (tab === 'swrlapi' ? swrlapiJava(chosen, vocab, opts) : tab === 'owlapi' ? owlapiJava(chosen, vocab, opts) : ''),
    [tab, chosen, vocab, opts.className, opts.fileName],
  );

  const tabs: [Tab, string][] = [
    ['diagram', 'Diagram'],
    ['swrl', 'Protégé'],
    ['swrlapi', 'SWRLAPI'],
    ['owlapi', 'OWL API'],
    ['checks', `Checks${ruleMsgs.length ? ` (${ruleMsgs.length})` : ''}`],
  ];

  return (
    <aside class="output" aria-label="Output">
      <ScrollFade class="tabs" role="tablist">
        {onCollapse && (
          <button type="button" class="collapse-btn" title="Hide this panel" aria-label="Hide the output panel" aria-expanded="true" onClick={onCollapse}>
            »
          </button>
        )}
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </ScrollFade>

      {tab === 'diagram' && (
        <div class="pane fade-in" role="tabpanel" key="diagram">
          {rule ? (
            <RuleDiagram rule={rule} messages={ruleMsgs} hoverAtom={hoverAtom} onHover={onHover} />
          ) : (
            <p class="muted">Select a rule.</p>
          )}
        </div>
      )}

      {tab === 'swrl' && (
        <div class="pane fade-in" role="tabpanel">
          {rule ? (
            <>
              <h3>{rule.name || '(no name)'}</h3>
              <pre class="code-block">{ruleText(rule)}</pre>
              <CopyButton text={ruleText(rule)} label="Copy rule" disabled={hasErrors(ruleMsgs)} />
              {hasErrors(ruleMsgs) && <p class="bad small">Fix the errors first (see Checks).</p>}
              <ol class="howto small">
                <li>In Protégé: Window → Tabs → SWRLTab.</li>
                <li>Click New. Type the name {rule.name && <code>{rule.name}</code>} and the comment.</li>
                <li>Paste the rule into the Body field and click OK.</li>
                <li>Run: OWL+SWRL → Drools, Run Drools, Drools → OWL. Do not skip the last button.</li>
              </ol>
            </>
          ) : (
            <p class="muted">Select a rule.</p>
          )}
          <details>
            <summary>All rules as text ({rules.length})</summary>
            <pre class="code-block">{rules.map((r) => `${r.name}: ${ruleText(r)}`).join('\n')}</pre>
            <CopyButton text={rules.map((r) => `${r.name}: ${ruleText(r)}`).join('\n')} label="Copy all" />
          </details>
        </div>
      )}

      {(tab === 'swrlapi' || tab === 'owlapi') && (
        <div class="pane fade-in" role="tabpanel">
          <div class="row code-bar">
            <label class="small">
              <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} /> All rules
            </label>
            <label class="small">
              <input type="radio" name="scope" checked={scope === 'one'} onChange={() => setScope('one')} /> Only this rule
            </label>
            <label class="small">
              <input type="checkbox" checked={wrap} onChange={() => setWrap(!wrap)} /> {T.code.wrap}
            </label>
            <CopyButton text={java} label="Copy code" />
          </div>
          {skipped > 0 && <p class="bad small">{skipped} rule(s) with errors are left out.</p>}
          <p class="muted small">
            {tab === 'swrlapi'
              ? 'Needs the SWRLAPI and SWRLAPI-Drools libraries (Maven) next to the OWL API.'
              : 'Plain OWL API. Each rule is built atom by atom, with its name in rdfs:label.'}{' '}
            Change the file name in the code if your ontology file has another name.
          </p>
          <pre class={`code-block java ${wrap ? 'wrap' : ''}`}>{java}</pre>
        </div>
      )}

      {tab === 'checks' && (
        <div class="pane fade-in" role="tabpanel">
          {rule ? <Checks msgs={ruleMsgs} /> : <p class="muted">Select a rule.</p>}
        </div>
      )}
    </aside>
  );
}
