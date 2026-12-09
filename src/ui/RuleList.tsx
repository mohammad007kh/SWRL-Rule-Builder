import { ruleText } from '../model/swrlText';
import type { Rule } from '../model/types';
import type { Message } from '../model/validate';
import type { Action } from '../state/store';
import { leaveThen, useFlip } from './motion';

interface RuleListProps {
  rules: readonly Rule[];
  selectedId: string | null;
  messages: ReadonlyMap<string, readonly Message[]>;
  dispatch: (a: Action) => void;
}

function Badge({ msgs }: { msgs: readonly Message[] }) {
  const errors = msgs.filter((m) => m.severity === 'error').length;
  const warnings = msgs.filter((m) => m.severity === 'warning').length;
  if (errors) return <span class="badge error" title={`${errors} error(s)`}>✕ {errors}</span>;
  if (warnings) return <span class="badge warning" title={`${warnings} warning(s)`}>! {warnings}</span>;
  return <span class="badge ok" title="Rule is valid">✓</span>;
}

export function RuleList({ rules, selectedId, messages, dispatch }: RuleListProps) {
  const selected = rules.find((r) => r.id === selectedId);
  const bodyRef = useFlip<HTMLTableSectionElement>(rules);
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
        <span class="muted small">Moving rules only changes this list, not the results.</span>
      </div>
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
          <tbody ref={bodyRef}>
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
                    onChange={() => dispatch({ type: 'updateRule', rule: { ...r, enabled: !r.enabled } })}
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
                  <button type="button" class="mini" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={(e) => { e.stopPropagation(); dispatch({ type: 'moveRule', id: r.id, delta: -1 }); }}>↑</button>
                  <button type="button" class="mini" aria-label={`Move ${r.name} down`} disabled={i === rules.length - 1} onClick={(e) => { e.stopPropagation(); dispatch({ type: 'moveRule', id: r.id, delta: 1 }); }}>↓</button>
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
    </section>
  );
}
