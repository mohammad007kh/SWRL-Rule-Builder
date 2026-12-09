import { useMemo } from 'preact/hooks';
import { buildRuleGraph, type GraphEdge, type GraphNode, type PatternGraph } from '../model/ruleGraph';
import { ruleSentence, type SentenceLine } from '../model/ruleSentence';
import type { Rule } from '../model/types';
import type { Message, Severity } from '../model/validate';
import { varHue } from './drag';

interface RuleDiagramProps {
  rule: Rule;
  messages: readonly Message[];
  hoverAtom: string | null;
  onHover: (atomId: string | null) => void;
}

type Hover = Pick<RuleDiagramProps, 'hoverAtom' | 'onHover'>;
type Box = Pick<GraphNode, 'x' | 'y' | 'w' | 'h' | 'row'>;
type Part = 'if' | 'then';

/** Room on both sides for edges that loop around the nodes. */
const PAD_X = 90;
const LOOP = 40;

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

interface EdgeGeometry {
  d: string;
  mx: number;
  my: number;
  anchor: 'middle' | 'start' | 'end';
}

/**
 * Curve from the bottom of a to the top of b when b is in the next row.
 * An edge that skips rows loops out to the left, one that goes up or sideways loops out to the right,
 * so no edge runs through another node.
 */
function edgePath(a: Box, b: Box, all: readonly Box[]): EdgeGeometry {
  if (b.row === a.row + 1) {
    const x1 = a.x + a.w / 2;
    const y1 = a.y + a.h;
    const x2 = b.x + b.w / 2;
    const y2 = b.y - 2;
    const c = Math.max(24, (y2 - y1) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`,
      // Labels sit near the target end, where sibling edges are far apart.
      mx: cubicAt(x1, x1, x2, x2, 0.72),
      my: cubicAt(y1, y1 + c, y2 - c, y2, 0.72) - 4,
      anchor: 'middle',
    };
  }
  const left = b.row > a.row;
  const lo = Math.min(a.row, b.row);
  const hi = Math.max(a.row, b.row);
  const passed = all.filter((n) => n.row >= lo && n.row <= hi);
  const out = left ? Math.min(...passed.map((n) => n.x)) - LOOP : Math.max(...passed.map((n) => n.x + n.w)) + LOOP;
  const x1 = left ? a.x : a.x + a.w;
  const x2 = left ? b.x - 2 : b.x + b.w + 2;
  const y1 = a.y + 15;
  const y2 = b.y + 15;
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

/** A small round number badge, as on the cards. Centered on (x, y). */
function NumBadge({ x, y, num, part }: { x: number; y: number; num: string; part: Part }) {
  const w = num.length > 1 ? 22 : 16;
  return (
    <g class={`gnum ${part}`} transform={`translate(${x - w / 2}, ${y - 8})`}>
      <rect width={w} height={16} rx={8} />
      <text x={w / 2} y={12}>{num}</text>
    </g>
  );
}

interface EdgeProps extends Hover {
  e: GraphEdge;
  a: Box;
  b: Box;
  all: readonly Box[];
  part: Part;
  sev?: Severity;
}

function Edge({ e, a, b, all, part, sev, hoverAtom, onHover }: EdgeProps) {
  const { d, mx, my, anchor } = edgePath(a, b, all);
  const tone = sev === 'error' ? 'error' : e.style === 'input' ? 'calc' : part;
  // Arrowheads for properties and for values feeding a calculation; never into a test.
  const intoTest = e.to.startsWith('c:');
  const marker = e.style === 'property' || (e.style === 'input' && !intoTest) ? `url(#arrow-${part}-${tone})` : undefined;
  const text = e.label ? (part === 'then' ? `+ ${e.label}` : e.label) : '';
  const textW = text.length * 6.6;
  // The number badge sits just before the label text.
  const numX = anchor === 'middle' ? mx - textW / 2 - 12 : anchor === 'start' ? mx + 8 : mx - textW - 12;
  const textX = anchor === 'start' ? mx + 20 : mx;
  return (
    <g
      class={`gedge ${tone} ${e.style} ${hoverAtom === e.atomId ? 'hl' : ''}`}
      onMouseEnter={() => onHover(e.atomId)}
      onMouseLeave={() => onHover(null)}
    >
      <path class="hit" d={d} />
      <path class="line" d={d} marker-end={marker} />
      {text && (
        <>
          <text class="elabel" x={textX} y={my + 4} style={{ textAnchor: anchor }}>{text}</text>
          <NumBadge x={numX} y={my} num={e.num} part={part} />
        </>
      )}
    </g>
  );
}

interface NodeProps extends Hover {
  n: GraphNode;
  part: Part;
  sevOf: Map<string, Severity>;
}

function Node({ n, part, sevOf, hoverAtom, onHover }: NodeProps) {
  const style = { transform: `translate(${n.x}px, ${n.y}px)` };
  if (n.kind === 'condition') {
    const sev = n.atomId ? sevOf.get(n.atomId) : undefined;
    return (
      <g
        class={`gnode condition ${sev ?? ''} ${n.atomId === hoverAtom ? 'hl' : ''}`}
        style={style}
        onMouseEnter={() => onHover(n.atomId ?? null)}
        onMouseLeave={() => onHover(null)}
      >
        <g class="pop">
          <rect width={n.w} height={n.h} rx={6} />
          {n.num && <NumBadge x={16} y={15} num={n.num} part={part} />}
          <text x={(n.w + 22) / 2} y={19}>{n.label}</text>
        </g>
      </g>
    );
  }
  const varStyle = n.varName ? { '--h': varHue(n.varName) } : undefined;
  return (
    <g class={`gnode ${n.kind} ${n.isVariable ? 'var' : 'const'}`} style={style}>
      <g class="pop">
        <rect class="nbox" width={n.w} height={n.h} rx={n.kind === 'value' ? 14 : 8} style={varStyle} />
        <text class="name" x={n.w / 2} y={19}>{n.label}</text>
        {n.labels.map((l, i) => (
          <g
            key={l.atomId}
            class={`glabel ${l.kind} ${part} ${sevOf.get(l.atomId) ?? ''} ${l.atomId === hoverAtom ? 'hl' : ''}`}
            transform={`translate(6, ${28 + i * 20})`}
            onMouseEnter={() => onHover(l.atomId)}
            onMouseLeave={() => onHover(null)}
          >
            <rect width={n.w - 12} height={17} rx={4} />
            <NumBadge x={11} y={8.5} num={l.num} part={part} />
            <text x={l.num.length > 1 ? 28 : 22} y={13}>{l.kind === 'class' && part === 'then' ? `+ ${l.text}` : l.text}</text>
          </g>
        ))}
      </g>
    </g>
  );
}

interface PictureProps extends Hover {
  graph: PatternGraph;
  part: Part;
  sevOf: Map<string, Severity>;
  label: string;
}

function Picture({ graph, part, sevOf, hoverAtom, onHover, label }: PictureProps) {
  if (graph.nodes.length === 0) return <p class="muted small">Nothing here yet.</p>;
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const w = graph.width + 2 * PAD_X;
  return (
    <div class="graph-wrap">
      <svg class="graph" width={w} height={graph.height} viewBox={`${-PAD_X} 0 ${w} ${graph.height}`} role="img" aria-label={label}>
        <defs>
          {(['if', 'then', 'calc', 'error'] as const).map((m) => (
            <marker key={m} id={`arrow-${part}-${m}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" class={`mk ${m}`} />
            </marker>
          ))}
        </defs>
        {graph.edges.map((e) => {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          if (!a || !b) return null;
          return <Edge key={e.id} e={e} a={a} b={b} all={graph.nodes} part={part} sev={sevOf.get(e.atomId)} hoverAtom={hoverAtom} onHover={onHover} />;
        })}
        {graph.nodes.map((n) => (
          <Node key={n.id} n={n} part={part} sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} />
        ))}
      </svg>
    </div>
  );
}

function Lines({ lines, part, hoverAtom, onHover }: Hover & { lines: readonly SentenceLine[]; part: Part }) {
  if (lines.length === 0) return <p class="muted small">(nothing yet)</p>;
  return (
    <ol class="slines">
      {lines.map((l) => (
        <li key={l.atomId} class={`sline ${l.atomId === hoverAtom ? 'hl' : ''}`} onMouseEnter={() => onHover(l.atomId)} onMouseLeave={() => onHover(null)}>
          <span class={`num ${part === 'if' ? 'body' : 'head'}`}>{l.num}</span>
          <span>{part === 'then' ? `add: ${l.text}` : l.text}</span>
        </li>
      ))}
    </ol>
  );
}

export function RuleDiagram({ rule, messages, hoverAtom, onHover }: RuleDiagramProps) {
  const graph = useMemo(() => buildRuleGraph(rule), [rule]);
  const sentence = useMemo(() => ruleSentence(rule), [rule]);
  const sevOf = useMemo(() => severityMap(messages), [messages]);
  const headVars = [...new Set(rule.head.flatMap((a) => a.args).flatMap((x) => (x.kind === 'var' ? [`?${x.name}`] : [])))];
  const ifWords = sentence.ifPart.map((l) => l.text).join(', ');
  const thenWords = sentence.thenPart.map((l) => l.text).join(', ');

  return (
    <div class="diagram">
      <section class="dpart if" aria-label="IF part">
        <header>
          <span class="skey if">IF</span>
          <span class="dtitle">the data has this pattern. <b>All</b> must be true, in any order.</span>
        </header>
        <Lines lines={sentence.ifPart} part="if" hoverAtom={hoverAtom} onHover={onHover} />
        <Picture graph={graph.ifPart} part="if" sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} label={`IF picture: ${ifWords}`} />
      </section>

      <div class="dthen-arrow" aria-hidden="true">⇓</div>

      <section class="dpart then" aria-label="THEN part">
        <header>
          <span class="skey then">THEN</span>
          <span class="dtitle">
            add these facts{headVars.length > 0 && <>, for the same {headVars.join(', ')} found in IF</>}.
          </span>
        </header>
        <Lines lines={sentence.thenPart} part="then" hoverAtom={hoverAtom} onHover={onHover} />
        <Picture graph={graph.thenPart} part="then" sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} label={`THEN picture: ${thenWords}`} />
      </section>

      <ul class="legend small">
        <li><span class="lg box" /> box: a thing (individual), with its classes inside</li>
        <li><span class="lg pill" /> rounded: a value; a test or calculation on it is written inside</li>
        <li><span class="lg if" /> arrow: a property the data must have</li>
        <li><span class="lg calc" /> dotted arrow: used to calculate</li>
        <li><span class="lg then" /> pink: what the rule adds (+)</li>
        <li><span class="num body">1</span> numbers match the cards. They are labels, not steps: Protégé checks all IF conditions together.</li>
      </ul>
    </div>
  );
}
