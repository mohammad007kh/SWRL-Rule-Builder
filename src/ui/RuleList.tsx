import type { Ref } from 'preact';
import { ruleText } from '../model/swrlText';
import type { Rule } from '../model/types';
import type { Message } from '../model/validate';
import type { Action } from '../state/store';
import { Menu } from './Menu';
import { leaveThen, useFlip } from './motion';
import { T } from './text';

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
  if (status === 'failed') {
    return (
      <span class="save-state failed" role="alert" title="This browser blocks storage (private mode, or storage is full). Copy your rules from the Protégé tab before you close or refresh the page.">
        ⚠ Not saved: refreshing loses your rules
      </span>
    );
  }
  return (
    <span class={`save-state ${status}`} role="status" title="Your rules are kept in this browser only. They stay after a refresh, but not in another browser or after clearing site data.">
      {status === 'saving' ? 'Saving…' : '✓ Saved in this browser'}
    </span>
  );
}

function Badge({ msgs }: { msgs: readonly Message[] }) {
  const errors = msgs.filter((m) => m.severity === 'error').length;
  const warnings = msgs.filter((m) => m.severity === 'warning').length;
  if (errors) return <span class="badge error" title={`${errors} error(s)`}>✕ {errors}</span>;
  if (warnings) return <span class="badge warning" title={`${warnings} warning(s)`}>! {warnings}</span>;
  return <span class="badge ok" title="Rule is valid">✓</span>;
}

export function RuleList({ rules, selectedId, messages, saveStatus, compact, dispatch }: RuleListProps) {
  const selected = rules.find((r) => r.id === selectedId);
  const bodyRef = useFlip<HTMLElement>(rules);
  const toggle = (r: Rule): void => dispatch({ type: 'updateRule', rule: { ...r, enabled: !r.enabled } });
  const move = (r: Rule, delta: -1 | 1): void => dispatch({ type: 'moveRule', id: r.id, delta });
  return (
    <section class="rulelist" aria-label="Rules">
      <div class="toolbar">
        <h2>Rules</h2>
        <button type="button" onClick={() => dispatch({ type: 'newRule' })}>+ New</button>
        <button type="button" disabled={!selected} onClick={() => selected && dispatch({ type: 'cloneRule', id: selected.id })}>Clone</button>
        <button
          type="button"
          class="danger"
          disabled={!selected}
          onClick={() => {
            if (selected && window.confirm(`Delete rule "${selected.name}"?`)) {
              const row = bodyRef.current?.querySelector(`[data-flip="${selected.id}"]`) ?? null;
              leaveThen(row, () => dispatch({ type: 'deleteRule', id: selected.id }));
            }
          }}
        >
          Delete
        </button>
        {!compact && <span class="muted small">Moving rules only changes this list, not the results.</span>}
        <SaveState status={saveStatus} />
      </div>
      {compact ? (
        <ul class="rule-cards" ref={bodyRef as Ref<HTMLUListElement>}>
          {rules.map((r, i) => (
            <li key={r.id} data-flip={r.id} class={`rule-card ${r.id === selectedId ? 'selected' : ''}`}>
              <label class="check-target">
                <input type="checkbox" checked={r.enabled} aria-label={`Enable ${r.name}`} onChange={() => toggle(r)} />
              </label>
              <button
                type="button"
                class="rule-pick"
                aria-current={r.id === selectedId ? 'true' : undefined}
                onClick={() => dispatch({ type: 'selectRule', id: r.id })}
              >
                <span class="rule-pick-top">
                  <span class="name">{r.name || '(no name)'}</span>
                  <Badge msgs={messages.get(r.id) ?? []} />
                </span>
                <span class="rule-text">{ruleText(r)}</span>
              </button>
              <Menu
                label={T.rules.menu(r.name)}
                items={[
                  { id: 'up', icon: '↑', label: T.rules.up, disabled: i === 0, onSelect: () => move(r, -1) },
                  { id: 'down', icon: '↓', label: T.rules.down, disabled: i === rules.length - 1, onSelect: () => move(r, 1) },
                ]}
              />
            </li>
          ))}
          {rules.length === 0 && <li class="muted pad">No rules yet. Click + New.</li>}
        </ul>
      ) : (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" title="Off: the rule is marked disabled in the Java code and in Protégé. Note that SWRLAPI's infer() still runs it; to really stop a rule, delete it.">On</th>
                <th scope="col">Name</th>
                <th scope="col">Rule</th>
                <th scope="col">Comment</th>
                <th scope="col"><span class="sr-only">Status</span></th>
                <th scope="col"><span class="sr-only">Move</span></th>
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
                      aria-label={`Enable ${r.name}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggle(r)}
                    />
                  </td>
                  <td>
                    <button type="button" class="link name" onClick={() => dispatch({ type: 'selectRule', id: r.id })}>
                      {r.name || '(no name)'}
                    </button>
                  </td>
                  <td class="code one-line" title={ruleText(r)}>{ruleText(r)}</td>
                  <td class="one-line muted">{r.comment}</td>
                  <td><Badge msgs={messages.get(r.id) ?? []} /></td>
                  <td class="nowrap">
                    <button type="button" class="mini" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(r, -1); }}>↑</button>
                    <button type="button" class="mini" aria-label={`Move ${r.name} down`} disabled={i === rules.length - 1} onClick={(e) => { e.stopPropagation(); move(r, 1); }}>↓</button>
                  </td>
                </tr>
              ))}
              {rules.length === 0 && (
                <tr>
                  <td colSpan={6} class="muted">No rules yet. Click + New.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
