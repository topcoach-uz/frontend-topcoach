/**
 * Visual building blocks of the SAT Prep pages: cards, meters, rings, the
 * score gauge and the score trajectory chart.
 *
 * Motion: data visuals fill once when they first appear (state indication).
 * They render empty on the first frame and fill on the next, so the CSS
 * transition in satx.scss runs; with reduced motion the transition is off and
 * they simply appear filled.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** False on the first paint, true right after: lets a fill transition from empty. */
export function useDrawn(): boolean {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setDrawn(true));
    });
    // Background tabs pause rAF; never leave a visual empty.
    const timer = window.setTimeout(() => setDrawn(true), 120);
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      window.clearTimeout(timer);
    };
  }, []);
  return drawn;
}

/** The rendered width of an element (for charts drawn at their real size). */
export function useElementWidth<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  const ref = useCallback((el: T | null) => setNode(el), []);
  useIsoLayoutEffect(() => {
    if (!node) return;
    const measure = () => setWidth(Math.round(node.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { ref, width };
}

export type Tone = "brand" | "ok" | "warn" | "danger" | "amber";

/** Accuracy colour: under 50% red, under 70% amber, otherwise green. */
export const accuracyTone = (pct: number): Tone => (pct < 50 ? "danger" : pct < 70 ? "warn" : "ok");

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function Card({
  as: Tag = "section",
  className,
  children,
  style,
  ...rest
}: {
  as?: "section" | "div" | "article" | "aside";
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}) {
  return (
    <Tag className={["satx-card", className].filter(Boolean).join(" ")} style={style} {...rest}>
      {children}
    </Tag>
  );
}

/** Entrance order for a card: staggers the page-load rise (40ms apart). */
export const rise = (index: number): CSSProperties => ({ ["--satx-i" as string]: index });

export function IconTile({ children, size = "md", tone = "brand" }: { children: ReactNode; size?: "sm" | "md" | "lg"; tone?: "brand" | "ok" | "muted" }) {
  return (
    <span className={`satx-tile satx-tile--${size} satx-tile--${tone}`} aria-hidden>
      {children}
    </span>
  );
}

/** A horizontal fill bar. `value` is 0–1. */
export function Meter({
  value,
  tone = "brand",
  size = "md",
  label,
  className,
}: {
  value: number;
  tone?: Tone;
  size?: "sm" | "md";
  label?: string;
  className?: string;
}) {
  const drawn = useDrawn();
  const v = clamp01(value);
  return (
    <span
      className={["satx-meter", `satx-meter--${tone}`, `satx-meter--${size}`, className].filter(Boolean).join(" ")}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <i style={{ transform: `scaleX(${drawn ? v : 0})` }} />
    </span>
  );
}

/** A percentage ring with the value in the middle. `pct` is 0–100. */
export function Ring({ pct, size = 64, tone = "brand", label }: { pct: number; size?: number; tone?: Tone; label: string }) {
  const drawn = useDrawn();
  const stroke = size * 0.1;
  const r = (size - stroke) / 2;
  const p = clamp01(pct / 100) * 100;
  return (
    <span className={`satx-ring satx-ring--${tone}`} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        <circle className="satx-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="satx-ring__fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          pathLength={100}
          strokeDasharray="100 100"
          strokeDashoffset={drawn ? 100 - p : 100}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <b aria-hidden style={{ fontSize: size >= 56 ? 16 : 12 }}>
        {Math.round(pct)}%
      </b>
    </span>
  );
}

// ─── Score gauge ──────────────────────────────────────────────────────

const G_W = 260;
const G_C = 130; // centre x and y (the arc's baseline)
const G_THICK = 15.6;
const G_R = G_C - G_THICK / 2; // radius of the stroke's centre line
const ARC = `M ${G_C - G_R} ${G_C} A ${G_R} ${G_R} 0 0 1 ${G_C + G_R} ${G_C}`;

const scalePct = (v: number, min: number, max: number) => clamp01((v - min) / (max - min));
const arcPoint = (pct: number) => {
  const a = Math.PI + Math.PI * pct;
  return { x: G_C + G_R * Math.cos(a), y: G_C + G_R * Math.sin(a) };
};

/** The SAT score on a 400–1600 half-dial, with the target marked. */
export function ScoreGauge({
  value,
  target,
  min = 400,
  max = 1600,
  caption = "Estimated score",
}: {
  value: number | null;
  target: number | null;
  min?: number;
  max?: number;
  caption?: string;
}) {
  const drawn = useDrawn();
  const p = value != null ? scalePct(value, min, max) * 100 : 0;
  const t = target != null ? scalePct(target, min, max) * 100 : null;
  const tp = t != null ? arcPoint(t / 100) : null;
  const start = arcPoint(0);
  return (
    <div
      className="satx-gauge"
      role="img"
      aria-label={`${caption}${value != null ? ` ${value}` : " not available yet"} on the ${min} to ${max} scale${target != null ? `, target ${target}` : ""}`}
    >
      <svg viewBox={`0 0 ${G_W} 150`} width={G_W} height={150} aria-hidden>
        <path className="satx-gauge__track" d={ARC} strokeWidth={G_THICK} />
        {value != null && t != null && t > p && (
          <path
            className={`satx-gauge__gap${drawn ? " is-drawn" : ""}`}
            d={ARC}
            strokeWidth={G_THICK}
            pathLength={100}
            strokeDasharray={`0 ${p} ${t - p} 100`}
          />
        )}
        {value != null && (
          <path
            className="satx-gauge__fill"
            d={ARC}
            strokeWidth={G_THICK}
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={drawn ? 100 - p : 100}
          />
        )}
        {tp && <circle className="satx-gauge__target" cx={tp.x} cy={tp.y} r={6.5} />}
        {value != null && (
          <g
            className="satx-gauge__you"
            style={{ transform: `rotate(${drawn ? (p / 100) * 180 : 0}deg)` }}
          >
            <circle cx={start.x} cy={start.y} r={8} />
          </g>
        )}
      </svg>
      <span className="satx-gauge__caption">{caption}</span>
      <strong className={`satx-gauge__value${value == null ? " is-empty" : ""}`}>{value ?? "—"}</strong>
      <span className="satx-gauge__min">{min}</span>
      <span className="satx-gauge__max">{max}</span>
    </div>
  );
}

// ─── Score trajectory ─────────────────────────────────────────────────

export interface TrendPoint {
  key: string;
  date: string;
  section: "math" | "reading-writing";
  score: number;
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * Section mock scores over time: Math and Reading & Writing as two series,
 * each attempt one evenly spaced step so close dates don't bunch up.
 */
export function TrendChart({ points, height = 170 }: { points: TrendPoint[]; height?: number }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const drawn = useDrawn();
  const scores = points.map((p) => p.score);
  const minS = Math.min(...scores);
  const maxS = Math.max(...scores);
  let lo = Math.floor((minS - 20) / 20) * 20;
  let hi = Math.ceil((maxS + 20) / 20) * 20;
  if (hi - lo < 80) {
    const mid = (hi + lo) / 2;
    lo = Math.floor((mid - 40) / 20) * 20;
    hi = lo + 80;
  }
  lo = Math.max(200, lo);
  hi = Math.min(800, Math.max(hi, lo + 40));
  // Round gridlines strictly inside the domain: 640 / 660 / 680 / 700, never 683.
  const step = [20, 40, 50, 100, 200].find((s) => (hi - lo) / s <= 5) ?? 200;
  const grid: number[] = [];
  for (let v = Math.floor(lo / step) * step + step; v < hi; v += step) grid.push(v);

  const X0 = 40;
  const X1 = Math.max(X0 + 40, width - 16);
  const Y0 = 28;
  const Y1 = height - 28;
  const xAt = (i: number) => (points.length === 1 ? (X0 + X1) / 2 : X0 + 18 + (i * (X1 - X0 - 36)) / (points.length - 1));
  const yAt = (v: number) => Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0);

  const series = (section: TrendPoint["section"]) =>
    points.map((p, i) => ({ ...p, x: xAt(i), y: yAt(p.score) })).filter((p) => p.section === section);
  const math = series("math");
  const rw = series("reading-writing");
  const line = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = (pts: { x: number; y: number }[]) =>
    pts.length > 1 ? `${line(pts)} L ${pts[pts.length - 1].x.toFixed(1)} ${Y1} L ${pts[0].x.toFixed(1)} ${Y1} Z` : "";

  return (
    <div ref={ref} className="satx-trend" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Section mock scores: ${points.map((p) => `${p.section === "math" ? "Math" : "Reading and Writing"} ${p.score} on ${fmtDay(p.date)}`).join(", ")}`}
        >
          <defs>
            <linearGradient id="satx-trend-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--tc-brand)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--tc-brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {grid.map((v) => (
            <g key={v}>
              <line className="satx-trend__grid" x1={X0} x2={X1} y1={yAt(v)} y2={yAt(v)} />
              <text className="satx-trend__axis" x={X0 - 10} y={yAt(v)} textAnchor="end" dominantBaseline="middle">
                {v}
              </text>
            </g>
          ))}
          {[math, rw].map((pts, si) =>
            pts.length > 1 ? (
              <g key={si} className={si === 0 ? "satx-trend__math" : "satx-trend__rw"}>
                <path className={`satx-trend__area${drawn ? " is-drawn" : ""}`} d={area(pts)} />
                <path
                  className="satx-trend__line"
                  d={line(pts)}
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={drawn ? 0 : 1}
                />
              </g>
            ) : null,
          )}
          {[...math.map((p) => ({ ...p, cls: "math", above: true })), ...rw.map((p) => ({ ...p, cls: "rw", above: math.length > 0 ? false : true }))].map(
            (p) => (
              <g key={p.key} className={`satx-trend__point satx-trend__point--${p.cls}${drawn ? " is-drawn" : ""}`}>
                <circle cx={p.x} cy={p.y} r={6} />
                <g transform={`translate(${p.x} ${p.above ? p.y - 22 : p.y + 22})`}>
                  <rect x={-17} y={-10} width={34} height={20} rx={10} />
                  <text textAnchor="middle" dominantBaseline="central">
                    {p.score}
                  </text>
                </g>
              </g>
            ),
          )}
          {points.map((p, i) => (
            <text key={p.key} className="satx-trend__axis" x={xAt(i)} y={height - 8} textAnchor="middle">
              {fmtDay(p.date)}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
