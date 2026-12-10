import { useMemo, useState } from 'preact/hooks';
import { buildRuleGraph, type GraphEdge, type GraphNode, type PatternGraph } from '../model/ruleGraph';
import { ruleSentence, type SentenceLine } from '../model/ruleSentence';
import type { Rule } from '../model/types';
import type { Message, Severity } from '../model/validate';
import { varHue } from './drag';
import { matches, NARROW } from './media';
import { usePref } from './prefs';
import { ScrollFade } from './ScrollFade';
import { code, plain } from '../i18n/code';
import { useI18n } from '../i18n/context';
import { sentenceText } from '../i18n/i18n';
import { Rich } from './Rich';

/** "Fit" never shrinks the picture below this; smaller text is hard to read on a phone. */
const MIN_SCALE = 0.85;

interface RuleDiagramProps {
  rule: Rule;
  messages: readonly Message[];
  hoverAtom: string | null;
  onHover: (atomId: string | null) => void;
}

type Hover = Pick<RuleDiagramProps, 'hoverAtom' | 'onHover'>;
type Box = Pick<GraphNode, 'x' | 'y' | 'w' | 'h' | 'row'>;
type Part = 'if' | 'then';

const LANE_GAP = 12;
const ROUND = 8;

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

/** Curve from the bottom of a to the top of b, for b in the next row. */
function directPath(a: Box, b: Box): EdgeGeometry {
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

/**
 * An edge that skips rows, goes up, or stays in its row: it leaves a downwards (or sideways, when going up),
 * crosses to a lane outside all nodes in the free gap below a's row, runs along the lane, and enters b from the side.
 * So it never runs through another node. dir = -1 for the left lane, +1 for the right lane.
 */
function lanePath(a: Box, b: Box, all: readonly Box[], lane: number, dir: -1 | 1): EdgeGeometry {
  const down = b.row > a.row;
  const rowBottom = Math.max(...all.filter((n) => n.row === a.row).map((n) => n.y + n.h));
  const x1 = down ? a.x + a.w / 2 : dir < 0 ? a.x : a.x + a.w;
  const y1 = down ? a.y + a.h : a.y + 15;
  const yA = down ? rowBottom + 18 : y1;
  const x2 = dir < 0 ? b.x - 2 : b.x + b.w + 2;
  const y2 = b.y + 15;
  const r = ROUND;
  const turnDown = y2 > yA ? 1 : -1;
  const start = down
    ? `M ${x1} ${y1} L ${x1} ${yA - r} Q ${x1} ${yA}, ${x1 + dir * r} ${yA}`
    : `M ${x1} ${y1}`;
  const d = `${start} L ${lane - dir * r} ${yA} Q ${lane} ${yA}, ${lane} ${yA + turnDown * r} L ${lane} ${y2 - turnDown * r} Q ${lane} ${y2}, ${lane - dir * r} ${y2} L ${x2} ${y2}`;
  return { d, mx: lane + dir * 6, my: (yA + y2) / 2 + 4, anchor: dir < 0 ? 'end' : 'start' };
}

interface Routed {
  e: GraphEdge;
  geo: EdgeGeometry;
}

/** Route every edge; lane edges get their own lane on the side nearer to their target. Returns the room each side needs. */
function routeEdges(graph: PatternGraph): { routed: Routed[]; padL: number; padR: number } {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  let left = 0;
  let right = 0;
  let padL = 10;
  let padR = 10;
  const routed: Routed[] = [];
  for (const e of graph.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    if (b.row === a.row + 1) {
      routed.push({ e, geo: directPath(a, b) });
      continue;
    }
    const dir: -1 | 1 = b.x + b.w / 2 < graph.width / 2 ? -1 : 1;
    const k = dir < 0 ? left++ : right++;
    const lane = dir < 0 ? 6 - k * LANE_GAP : graph.width - 6 + k * LANE_GAP;
    const labelRoom = e.label ? (e.label.length + 2) * 6.6 + 34 : 0;
    const need = 16 + k * LANE_GAP + labelRoom;
    if (dir < 0) padL = Math.max(padL, need);
    else padR = Math.max(padR, need);
    routed.push({ e, geo: lanePath(a, b, graph.nodes, lane, dir) });
  }
  return { routed, padL, padR };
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
  geo: EdgeGeometry;
  part: Part;
  sev?: Severity;
}

function Edge({ e, geo, part, sev, hoverAtom, onHover }: EdgeProps) {
  const { d, mx, my, anchor } = geo;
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
  /** true: shrink to the panel width (down to MIN_SCALE); false: natural size, scroll sideways. */
  fit: boolean;
}

function Picture({ graph, part, sevOf, hoverAtom, onHover, label, fit }: PictureProps) {
  const { t } = useI18n();
  if (graph.nodes.length === 0) return <p class="muted small">{t.diagram.nothingHere}</p>;
  const { routed, padL, padR } = routeEdges(graph);
  const w = graph.width + padL + padR;
  return (
    <ScrollFade class="graph-wrap">
      <svg
        class={`graph ${fit ? 'fit' : 'full'}`}
        style={fit ? { minWidth: `${Math.round(w * MIN_SCALE)}px` } : undefined}
        width={w}
        height={graph.height} viewBox={`${-padL} 0 ${w} ${graph.height}`} role="img" aria-label={plain(label)}>
        <defs>
          {(['if', 'then', 'calc', 'error'] as const).map((m) => (
            <marker key={m} id={`arrow-${part}-${m}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" class={`mk ${m}`} />
            </marker>
          ))}
        </defs>
        {routed.map(({ e, geo }) => (
          <Edge key={e.id} e={e} geo={geo} part={part} sev={sevOf.get(e.atomId)} hoverAtom={hoverAtom} onHover={onHover} />
        ))}
        {graph.nodes.map((n) => (
          <Node key={n.id} n={n} part={part} sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} />
        ))}
      </svg>
    </ScrollFade>
  );
}

/** The numbered lines in words, in a section the student can close. The choice is remembered. */
function Lines({ lines, part, hoverAtom, onHover }: Hover & { lines: readonly SentenceLine[]; part: Part }) {
  const { t } = useI18n();
  const [open, setOpen] = usePref(`words-${part}`, true);
  if (lines.length === 0) return <p class="muted small">{t.diagram.nothingYet}</p>;
  return (
    <details class="dsection" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{t.diagram.inWords(lines.length)}</summary>
      <LineList lines={lines} part={part} hoverAtom={hoverAtom} onHover={onHover} />
    </details>
  );
}

function LineList({ lines, part, hoverAtom, onHover }: Hover & { lines: readonly SentenceLine[]; part: Part }) {
  const i18n = useI18n();
  return (
    <ol class="slines">
      {lines.map((l) => (
        <li key={l.atomId} class={`sline ${l.atomId === hoverAtom ? 'hl' : ''}`} onMouseEnter={() => onHover(l.atomId)} onMouseLeave={() => onHover(null)}>
          <span class={`num ${part === 'if' ? 'body' : 'head'}`}>{l.num}</span>
          <span><Rich text={part === 'then' ? `${i18n.t.diagram.add} ${sentenceText(i18n, l.part)}` : sentenceText(i18n, l.part)} /></span>
        </li>
      ))}
    </ol>
  );
}

export function RuleDiagram({ rule, messages, hoverAtom, onHover }: RuleDiagramProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const graph = useMemo(() => buildRuleGraph(rule), [rule]);
  const sentence = useMemo(() => ruleSentence(rule), [rule]);
  const sevOf = useMemo(() => severityMap(messages), [messages]);
  const headVars = [...new Set(rule.head.flatMap((a) => a.args).flatMap((x) => (x.kind === 'var' ? [`?${x.name}`] : [])))];
  const ifWords = i18n.list(sentence.ifPart.map((l) => sentenceText(i18n, l.part)), 'unit');
  const thenWords = i18n.list(sentence.thenPart.map((l) => sentenceText(i18n, l.part)), 'unit');
  // Phones start at 100% (readable, scroll sideways); wider screens start at Fit.
  const [fit, setFit] = useState(() => !matches(NARROW));

  return (
    <div class="diagram">
      <div class="zoom row" role="group" aria-label={t.diagram.zoom}>
        <span class="muted small">{t.diagram.zoom}:</span>
        <button type="button" class="mini" aria-pressed={fit} onClick={() => setFit(true)}>{t.diagram.fit}</button>
        <button type="button" class="mini" aria-pressed={!fit} onClick={() => setFit(false)}>{t.diagram.full}</button>
      </div>
      <section class="dpart if" aria-label={t.diagram.ifPart}>
        <header>
          <span class="skey if">{t.zone.if}</span>
          <span class="dtitle"><Rich text={t.diagram.ifTitle} /></span>
        </header>
        <Lines lines={sentence.ifPart} part="if" hoverAtom={hoverAtom} onHover={onHover} />
        <Picture graph={graph.ifPart} part="if" sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} label={t.diagram.ifPicture(ifWords)} fit={fit} />
      </section>

      <div class="dthen-arrow" aria-hidden="true">⇓</div>

      <section class="dpart then" aria-label={t.diagram.thenPart}>
        <header>
          <span class="skey then">{t.zone.then}</span>
          <span class="dtitle">
            <Rich text={headVars.length > 0 ? t.diagram.thenTitleVars(code(headVars.join(', '))) : t.diagram.thenTitle} />
          </span>
        </header>
        <Lines lines={sentence.thenPart} part="then" hoverAtom={hoverAtom} onHover={onHover} />
        <Picture graph={graph.thenPart} part="then" sevOf={sevOf} hoverAtom={hoverAtom} onHover={onHover} label={t.diagram.thenPicture(thenWords)} fit={fit} />
      </section>

      <Legend />
    </div>
  );
}

function Legend() {
  const { t } = useI18n();
  const [open, setOpen] = usePref('legend', true);
  return (
    <details class="dsection legend-box" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{t.diagram.legendTitle}</summary>
      <ul class="legend small">
        <li><span class="lg box" /> <span><Rich text={t.diagram.legendBox} /></span></li>
        <li><span class="lg pill" /> <span><Rich text={t.diagram.legendPill} /></span></li>
        <li><span class="lg if" /> <span><Rich text={t.diagram.legendArrow} /></span></li>
        <li><span class="lg calc" /> <span><Rich text={t.diagram.legendDotted} /></span></li>
        <li><span class="lg then" /> <span><Rich text={t.diagram.legendPink} /></span></li>
        <li><span class="num body">1</span> <span><Rich text={t.diagram.legendNumbers} /></span></li>
      </ul>
    </details>
  );
}
