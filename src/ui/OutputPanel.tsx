import { useMemo, useState } from 'preact/hooks';
import { javaIdent, owlapiJava, swrlapiJava } from '../model/javaCode';
import { ruleText } from '../model/swrlText';
import type { Rule, Vocabulary } from '../model/types';
import { DICTIONARY_BASE, hasErrors, type Message } from '../model/validate';
import { CopyButton } from './CopyButton';
import { usePref } from './prefs';
import { RuleDiagram } from './RuleDiagram';
import { ScrollFade } from './ScrollFade';
import { code } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { messageText } from '../i18n/i18n';
import { Rich } from './Rich';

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
  const i18n = useI18n();
  const { t } = i18n;
  if (msgs.length === 0) return <p class="ok-text">{t.output.noProblems}</p>;
  return (
    <ul class="msgs">
      {msgs.map((m, i) => {
        const { text, fix } = messageText(i18n, m);
        return (
          <li key={i} class={m.severity}>
            <div>
              <bdi class="code-tag" dir="ltr">{m.code}</bdi> <span class="sev">{t.output.severity[m.severity]}</span>
            </div>
            <p><Rich text={text} /></p>
            <p class="fix"><Rich text={fix} /></p>
            {m.slug && (
              <a href={`${DICTIONARY_BASE}${m.slug}/`} target="_blank" rel="noopener noreferrer" hrefLang="en">
                {t.output.readMore}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function OutputPanel({ rule, rules, vocab, messages, hoverAtom, onHover, onCollapse }: OutputPanelProps) {
  const { t, count, dir } = useI18n();
  const rtl = dir === 'rtl';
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
    ['diagram', t.output.tabDiagram],
    ['swrl', 'Protégé'],
    ['swrlapi', 'SWRLAPI'],
    ['owlapi', 'OWL API'],
    ['checks', ruleMsgs.length ? t.output.tabChecksCount(ruleMsgs.length) : t.output.tabChecks],
  ];

  return (
    <aside class="output" aria-label={t.output.label}>
      <ScrollFade class="tabs" role="tablist">
        {onCollapse && (
          <button type="button" class="collapse-btn" title={t.panels.hidePanel} aria-label={t.panels.hideOutput} aria-expanded="true" onClick={onCollapse}>
            {rtl ? '«' : '»'}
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
            <p class="muted">{t.output.selectRule}</p>
          )}
        </div>
      )}

      {tab === 'swrl' && (
        <div class="pane fade-in" role="tabpanel">
          {rule ? (
            <>
              <h3>{rule.name ? <bdi dir="ltr">{rule.name}</bdi> : t.rules.noName}</h3>
              <pre class="code-block">{ruleText(rule)}</pre>
              <CopyButton text={ruleText(rule)} label={t.output.copyRule} disabled={hasErrors(ruleMsgs)} />
              {hasErrors(ruleMsgs) && <p class="bad small"><Rich text={t.output.fixFirst} /></p>}
              <ol class="howto small">
                <li><Rich text={t.output.howto1} /></li>
                <li><Rich text={t.output.howto2(rule.name ? code(rule.name) : '')} /></li>
                <li><Rich text={t.output.howto3} /></li>
                <li><Rich text={t.output.howto4} /></li>
              </ol>
            </>
          ) : (
            <p class="muted">{t.output.selectRule}</p>
          )}
          <details>
            <summary>{t.output.allRules(rules.length)}</summary>
            <pre class="code-block">{rules.map((r) => `${r.name}: ${ruleText(r)}`).join('\n')}</pre>
            <CopyButton text={rules.map((r) => `${r.name}: ${ruleText(r)}`).join('\n')} label={t.output.copyAll} />
          </details>
        </div>
      )}

      {(tab === 'swrlapi' || tab === 'owlapi') && (
        <div class="pane fade-in" role="tabpanel">
          <div class="row code-bar">
            <label class="small">
              <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} /> {t.output.scopeAll}
            </label>
            <label class="small">
              <input type="radio" name="scope" checked={scope === 'one'} onChange={() => setScope('one')} /> {t.output.scopeOne}
            </label>
            <label class="small">
              <input type="checkbox" checked={wrap} onChange={() => setWrap(!wrap)} /> {t.output.wrap}
            </label>
            <CopyButton text={java} label={t.output.copyCode} />
          </div>
          {skipped > 0 && <p class="bad small"><Rich text={t.output.skipped(count(t.counts.rules, skipped))} /></p>}
          <p class="muted small">
            <Rich text={tab === 'swrlapi' ? t.output.swrlapiNote : t.output.owlapiNote} />{' '}
            <Rich text={t.output.fileNote} />
          </p>
          <pre class={`code-block java ${wrap ? 'wrap' : ''}`}>{java}</pre>
        </div>
      )}

      {tab === 'checks' && (
        <div class="pane fade-in" role="tabpanel">
          {rule ? <Checks msgs={ruleMsgs} /> : <p class="muted">{t.output.selectRule}</p>}
        </div>
      )}
    </aside>
  );
}
