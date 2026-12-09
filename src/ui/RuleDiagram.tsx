import { useMemo } from 'preact/hooks';
import { buildRuleGraph, type GraphEdge, type GraphNode } from '../model/ruleGraph';

/** Room on both sides for edges that loop around the nodes. */
const PAD_X = 110;
import { ruleSentence } from '../model/ruleSentence';
import type { Rule } from '../model/types';
import type { Message, Severity } from '../model/validate';
import { varHue } from './drag';

interface RuleDiagramProps {
  rule: Rule;
  messages: readonly Message[];
  hoverAtom: string | null;
  onHover: (atomId: string | null) => void;
}

type Box = Pick<GraphNode, 'x' | 'y' | 'w' | 'h' | 'row'>;

const LOOP = 46;

/** Point on a cubic curve at t. */
function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/**
 * Curve from the bottom of a to the top of b when b is in the next row.
 * An edge that skips rows loops out to the left, and one that goes up or sideways loops out to the right,
 * so no edge runs through another node.
 */
function edgePath(a: Box, b: Box, all: readonly Box[]): { d: string; mx: number; my: number; anchor: 'middle' | 'start' | 'end' } {
  const below = b.row > a.row;
  const skips = b.row > a.row + 1;
  if (below && !skips) {
    const x1 = a.x + a.w / 2;
    const y1 = a.y + a.h;
    const x2 = b.x + b.w / 2;
    const y2 = b.y - 2;
    const c = Math.max(24, (y2 - y1) / 2);
    const t = 0.62;
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`,
      mx: cubicAt(x1, x1, x2, x2, t),
      my: cubicAt(y1, y1 + c, y2 - c, y2, t),
      anchor: 'middle',
    };
  }
  const left = below;
  const x1 = left ? a.x : a.x + a.w;
  const x2 = left ? b.x - 2 : b.x + b.w + 2;
  const y1 = a.y + 15;
  const y2 = b.y + 15;
  // Clear every node in the rows the loop passes.
  const lo = Math.min(a.row, b.row);
  const hi = Math.max(a.row, b.row);
  const passed = all.filter((n) => n.row >= lo && n.row <= hi);
  const out = left
    ? Math.min(...passed.map((n) => n.x)) - LOOP
    : Math.max(...passed.map((n) => n.x + n.w)) + LOOP;
  // The label sits just outside the loop, so it never covers a node.
  const edgeX = cubicAt(x1, out, out, x2, 0.5);
  return {
    d: `M ${x1} ${y1} C ${out} ${y1}, ${out} ${y2}, ${x2} ${y2}`,
    mx: left ? edgeX - 5 : edgeX + 5,
    my: (y1 + y2) / 2,
    anchor: left ? 'end' : 'start',
  };
}

function severityMap(messages: readonly Message[]): Map<string, Severity> {
  const m = new Map<string, Severity>();
  for (const msg of messages) {
    if (!msg.atomId || m.get(msg.atomId) === 'error') continue;
    if (msg.severity !== 'info') m.set(msg.atomId, msg.severity);
  }
  return m;
}

const MARKERS = ['body', 'head', 'builtin', 'error'] as const;

interface EdgeProps {
  e: GraphEdge;
  a: Box;
  b: Box;
  all: readonly Box[];
  sev?: Severity;
  hl: boolean;
  onHover: RuleDiagramProps['onHover'];
}

function Edge({ e, a, b, all, sev, hl, onHover }: EdgeProps) {
  const { d, mx, my, anchor } = edgePath(a, b, all);
  const builtin = e.style === 'input' || e.style === 'result';
  const tone = sev === 'error' ? 'error' : builtin ? 'builtin' : e.zone === 'head' ? 'head' : 'body';
  const marker = e.style === 'input' || e.style === 'same' || e.style === 'different' ? undefined : `url(#arrow-${tone})`;
  return (
    <g
      class={`gedge ${tone} ${e.style} ${hl ? 'hl' : ''}`}
      onMouseEnter={() => onHover(e.atomId)}
      onMouseLeave={() => onHover(null)}
    >
      <path class="hit" d={d} style={{ d: `path('${d}')` }} />
      <path class="line" d={d} style={{ d: `path('${d}')` }} marker-end={marker} />
      {e.label && (
        <text class="elabel" x={mx} y={my + 4} style={{ textAnchor: anchor }}>
          {e.zone === 'head' ? `+ ${e.label}` : e.label}
        </text>
      )}
    </g>
  );
}

function Node({ n, sevOf, hoverAtom, onHover }: { n: GraphNode; sevOf: Map<string, Severity>; hoverAtom: string | null; onHover: RuleDiagramProps['onHover'] }) {
  const sev = n.atomId ? sevOf.get(n.atomId) : undefined;
  const hl = !!n.atomId && n.atomId === hoverAtom;
  const style = { transform: `translate(${n.x}px, ${n.y}px)` };
  if (n.kind === 'builtin') {
    return (
      <g class={`gnode builtin ${sev ?? ''} ${hl ? 'hl' : ''}`} style={style} onMouseEnter={() => onHover(n.atomId ?? null)} onMouseLeave={() => onHover(null)}>
        <g class="pop">
          <rect width={n.w} height={n.h} rx={6} />
          <text x={n.w / 2} y={19}>{n.label}</text>
        </g>
      </g>
    );
  }
  const varStyle = n.varName ? { '--h': varHue(n.varName) } : undefined;
  return (
    <g class={`gnode ${n.kind} ${n.isVariable ? 'var' : 'const'}`} style={style}>
      <g class="pop">
        <rect class="body" width={n.w} height={n.h} rx={n.kind === 'value' ? 15 : 10} style={varStyle} />
        <text class="name" x={n.w / 2} y={19}>{n.label}</text>
        {n.tags.map((t, i) => {
          const tagSev = sevOf.get(t.atomId);
          return (
            <g
              key={t.atomId}
              class={`gtag zone-${t.zone} ${tagSev ?? ''} ${t.atomId === hoverAtom ? 'hl' : ''}`}
              transform={`translate(8, ${28 + i * 20})`}
              onMouseEnter={() => onHover(t.atomId)}
              onMouseLeave={() => onHover(null)}
            >
              <rect width={n.w - 16} height={16} rx={8} />
              <text x={(n.w - 16) / 2} y={12}>{t.zone === 'head' ? `+ ${t.name}` : t.name}</text>
            </g>
          );
        })}
      </g>
    </g>
  );
}

export function RuleDiagram({ rule, messages, hoverAtom, onHover }: RuleDiagramProps) {
  const graph = useMemo(() => buildRuleGraph(rule), [rule]);
  const sentence = useMemo(() => ruleSentence(rule), [rule]);
  const sevOf = useMemo(() => severityMap(messages), [messages]);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const empty = rule.body.length === 0 && rule.head.length === 0;

  return (
    <div class="diagram">
      <div class="sentence" aria-label="The rule in words">
        <div class="srow">
          <span class="skey if">IF</span>
          <span class="sparts">
            {sentence.ifPart.length === 0 && <span class="muted">(nothing yet)</span>}
            {sentence.ifPart.map((s, i) => (
              <span key={i} class={`spart ${hoverAtom === rule.body[i]?.id ? 'hl' : ''}`} onMouseEnter={() => onHover(rule.body[i]?.id ?? null)} onMouseLeave={() => onHover(null)}>
                {i > 0 && <span class="sand">and </span>}
                {s}
              </span>
            ))}
          </span>
        </div>
        <div class="srow">
          <span class="skey then">THEN</span>
          <span class="sparts">
            {sentence.thenPart.length === 0 && <span class="muted">(nothing yet)</span>}
            {sentence.thenPart.map((s, i) => (
              <span key={i} class={`spart new ${hoverAtom === rule.head[i]?.id ? 'hl' : ''}`} onMouseEnter={() => onHover(rule.head[i]?.id ?? null)} onMouseLeave={() => onHover(null)}>
                {i > 0 && <span class="sand">and </span>}
                {s}
              </span>
            ))}
          </span>
        </div>
      </div>

      {empty ? (
        <p class="muted pad">Add atoms to see the rule as a picture.</p>
      ) : (
        <div class="graph-wrap">
          <svg
            class="graph"
            width={graph.width + 2 * PAD_X}
            height={graph.height}
            viewBox={`${-PAD_X} 0 ${graph.width + 2 * PAD_X} ${graph.height}`}
            role="img"
            aria-label={`Diagram of ${rule.name}: ${[...sentence.ifPart].join(', ')} then ${sentence.thenPart.join(', ')}`}
          >
            <defs>
              {MARKERS.map((m) => (
                <marker key={m} id={`arrow-${m}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M 0 0 L 10 5 L 0 10 z" class={`mk ${m}`} />
                </marker>
              ))}
            </defs>
            <g>
              {graph.edges.map((e) => {
                const a = byId.get(e.from);
                const b = byId.get(e.to);
                if (!a || !b) return null;
                return <Edge key={e.id} e={e} a={a} b={b} all={graph.nodes} sev={sevOf.get(e.atomId)} hl={hoverAtom === e.atomId} onHover={onHover} />;
              })}
              {graph.nodes.map((n) => (
                <Node key={n.id} n={n} sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} />
              ))}
            </g>
          </svg>
        </div>
      )}

      <ul class="legend small">
        <li><span class="lg body" /> IF: what must already be true</li>
        <li><span class="lg head" /> THEN: what the rule adds (+)</li>
        <li><span class="lg builtin" /> built-in: compares or computes values</li>
        <li><span class="lg value" /> value (number, text, date)</li>
      </ul>
    </div>
  );
}
