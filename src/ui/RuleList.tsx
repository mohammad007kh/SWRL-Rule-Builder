import type { Ref } from 'preact';
import { ruleText } from '../model/swrlText';
import type { Rule } from '../model/types';
import type { Message } from '../model/validate';
import type { Action } from '../state/store';
import { Menu } from './Menu';
import { leaveThen, useFlip } from './motion';
import { code, plain } from '../i18n/code';
import { useI18n } from '../i18n/context';

interface RuleListProps {
  rules: readonly Rule[];
  selectedId: string | null;
  messages: ReadonlyMap<string, readonly Message[]>;
  saveStatus: SaveStatus;
  /** Phones: a list with the rule text under the name, instead of a table. */
  compact: boolean;
  dispatch: (a: Action) => void;
}

export type SaveStatus = 'saved' | 'saving' | 'failed';

function SaveState({ status }: { status: SaveStatus }) {
  const { t } = useI18n();
  if (status === 'failed') {
    return (
      <span class="save-state failed" role="alert" title={plain(t.rules.notSavedTitle)}>
        {t.rules.notSaved}
      </span>
    );
  }
  return (
    <span class={`save-state ${status}`} role="status" title={plain(t.rules.savedTitle)}>
      {status === 'saving' ? t.rules.saving : t.rules.saved}
    </span>
  );
}

function Badge({ msgs }: { msgs: readonly Message[] }) {
  const { t, count, num } = useI18n();
  const errors = msgs.filter((m) => m.severity === 'error').length;
  const warnings = msgs.filter((m) => m.severity === 'warning').length;
  if (errors) return <span class="badge error" title={count(t.counts.errors, errors)}>✕ {num(errors)}</span>;
  if (warnings) return <span class="badge warning" title={count(t.counts.warnings, warnings)}>! {num(warnings)}</span>;
  return <span class="badge ok" title={t.rules.valid}>✓</span>;
}

export function RuleList({ rules, selectedId, messages, saveStatus, compact, dispatch }: RuleListProps) {
  const { t } = useI18n();
  const selected = rules.find((r) => r.id === selectedId);
  const nameOf = (r: Rule) => (r.name ? <bdi dir="ltr">{r.name}</bdi> : t.rules.noName);
  const bodyRef = useFlip<HTMLElement>(rules);
  const toggle = (r: Rule): void => dispatch({ type: 'updateRule', rule: { ...r, enabled: !r.enabled } });
  const move = (r: Rule, delta: -1 | 1): void => dispatch({ type: 'moveRule', id: r.id, delta });
  return (
    <section class="rulelist" aria-label={t.rules.title}>
      <div class="toolbar">
        <h2>{t.rules.title}</h2>
        <button type="button" onClick={() => dispatch({ type: 'newRule' })}>{t.rules.new}</button>
        <button type="button" disabled={!selected} onClick={() => selected && dispatch({ type: 'cloneRule', id: selected.id })}>{t.rules.clone}</button>
        <button
          type="button"
          class="danger"
          disabled={!selected}
          onClick={() => {
            if (selected && window.confirm(plain(t.rules.confirmDelete(code(selected.name))))) {
              const row = bodyRef.current?.querySelector(`[data-flip="${selected.id}"]`) ?? null;
              leaveThen(row, () => dispatch({ type: 'deleteRule', id: selected.id }));
            }
          }}
        >
          {t.rules.delete}
        </button>
        {!compact && <span class="muted small">{t.rules.movingHint}</span>}
        <SaveState status={saveStatus} />
      </div>
      {compact ? (
        <ul class="rule-cards" ref={bodyRef as Ref<HTMLUListElement>}>
          {rules.map((r, i) => (
            <li key={r.id} data-flip={r.id} class={`rule-card ${r.id === selectedId ? 'selected' : ''}`}>
              <label class="check-target">
                <input type="checkbox" checked={r.enabled} aria-label={plain(t.rules.enable(code(r.name)))} onChange={() => toggle(r)} />
              </label>
              <button
                type="button"
                class="rule-pick"
                aria-current={r.id === selectedId ? 'true' : undefined}
                onClick={() => dispatch({ type: 'selectRule', id: r.id })}
              >
                <span class="rule-pick-top">
                  <span class="name">{nameOf(r)}</span>
                  <Badge msgs={messages.get(r.id) ?? []} />
                </span>
                <span class="rule-text" dir="ltr">{ruleText(r)}</span>
              </button>
              <Menu
                label={t.rules.menu(code(r.name))}
                items={[
                  { id: 'up', icon: '↑', label: t.rules.up, disabled: i === 0, onSelect: () => move(r, -1) },
                  { id: 'down', icon: '↓', label: t.rules.down, disabled: i === rules.length - 1, onSelect: () => move(r, 1) },
                ]}
              />
            </li>
          ))}
          {rules.length === 0 && <li class="muted pad">{t.rules.none}</li>}
        </ul>
      ) : (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" title={plain(t.rules.colOnTitle)}>{t.rules.colOn}</th>
                <th scope="col">{t.rules.colName}</th>
                <th scope="col">{t.rules.colRule}</th>
                <th scope="col">{t.rules.colComment}</th>
                <th scope="col"><span class="sr-only">{t.rules.colStatus}</span></th>
                <th scope="col"><span class="sr-only">{t.rules.colMove}</span></th>
              </tr>
            </thead>
            <tbody ref={bodyRef as Ref<HTMLTableSectionElement>}>
              {rules.map((r, i) => (
                <tr
                  key={r.id}
                  data-flip={r.id}
                  class={r.id === selectedId ? 'selected' : ''}
                  aria-selected={r.id === selectedId}
                  onClick={() => dispatch({ type: 'selectRule', id: r.id })}
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      aria-label={plain(t.rules.enable(code(r.name)))}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggle(r)}
                    />
                  </td>
                  <td>
                    <button type="button" class="link name" onClick={() => dispatch({ type: 'selectRule', id: r.id })}>
                      {nameOf(r)}
                    </button>
                  </td>
                  <td class="code one-line" dir="ltr" title={ruleText(r)}>{ruleText(r)}</td>
                  <td class="one-line muted" dir="auto">{r.comment}</td>
                  <td><Badge msgs={messages.get(r.id) ?? []} /></td>
                  <td class="nowrap">
                    <button type="button" class="mini" aria-label={plain(t.rules.moveUp(code(r.name)))} disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(r, -1); }}>↑</button>
                    <button type="button" class="mini" aria-label={plain(t.rules.moveDown(code(r.name)))} disabled={i === rules.length - 1} onClick={(e) => { e.stopPropagation(); move(r, 1); }}>↓</button>
                  </td>
                </tr>
              ))}
              {rules.length === 0 && (
                <tr>
                  <td colSpan={6} class="muted">{t.rules.none}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
