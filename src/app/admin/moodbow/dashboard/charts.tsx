// Server-rendered SVG charts, ported from plans/evidence/dashboard/sketch.html (the dataviz skill's marks: thin
// bars with a 4 px rounded data end, 2 px lines, a 2 px gap between stacked fills, recessive grid). Colours are CSS
// variables (--s1..--s4 categorical in the validated order, --o1..--o4 the ordinal ramp) in dashboard.module.css.
// Hover text is a data-tip attribute; tip.tsx shows it. CSP: the admin middleware's style-src has 'unsafe-inline',
// so the few style={} attributes here are allowed; no script is inline.
import type { ReactNode } from "react";
import s from "./dashboard.module.css";

export const fmt = (n: number) => n.toLocaleString("en-US");
const at = (xs: number[], i: number): number => xs[i] ?? 0;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return v;
}

// Rounded data end only: the top for vertical bars, the right end for horizontal ones.
function barPath(x: number, y: number, w: number, h: number, r: number, dir: "up" | "right") {
  if (h <= 0 || w <= 0) return "";
  r = Math.min(r, w / 2, h / 2);
  if (dir === "up") return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

function AxisY({ x0, x1, y0, y1, max, ticks = 4 }: { x0: number; x1: number; y0: number; y1: number; max: number; ticks?: number }) {
  return (
    <>
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const y = y0 - (y0 - y1) * (i / ticks);
        return (
          <g key={i}>
            <line x1={x0} x2={x1} y1={y} y2={y} stroke={i ? "var(--grid)" : "var(--axis)"} strokeWidth={1} />
            <text x={x0 - 6} y={y + 4} textAnchor="end">{fmt((max / ticks) * i)}</text>
          </g>
        );
      })}
    </>
  );
}

export type Series = { name: string; color: string; values: number[] };

// empty: there's nothing to draw, and these words say so in the chart's place.
export function Card(props: { title: string; sub: string; src: ReactNode; legend?: [string, string][]; empty?: string;
                              table?: { head: string[]; rows: (string | number)[][] }; children: ReactNode }) {
  return (
    <section className={s.card}>
      <h3>{props.title}</h3>
      <p className={s.sub}>{props.sub}</p>
      {props.legend && !props.empty && (
        <div className={s.legend}>
          {props.legend.map(([n, v]) => (
            <span key={n}><i style={{ background: `var(${v})` }} />{n}</span>
          ))}
        </div>
      )}
      {props.empty ? <p className={s.empty}>{props.empty}</p> : props.children}
      <div className={s.src}>Source: {props.src}</div>
      {props.table && !props.empty && (
        <details className={s.details}>
          <summary>Table view</summary>
          <table>
            <thead><tr>{props.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {props.table.rows.map((r, i) => (
                <tr key={i}>{r.map((x, j) => <td key={j} className={j ? s.n : undefined}>{typeof x === "number" ? fmt(x) : x}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

export function VStack({ cats, series, every = 5 }: { cats: string[]; series: Series[]; every?: number }) {
  const W = 560, H = 220, L = 44, R = 8, T = 10, B = 26;
  // Every value read goes through at(): the repo's tsconfig has noUncheckedIndexedAccess.
  const tot = cats.map((_, i) => series.reduce((a, x) => a + at(x.values, i), 0));
  const max = niceMax(Math.max(0, ...tot));
  const bw = (W - L - R) / Math.max(cats.length, 1);
  // Never wider than 72, so three days are columns and not blocks.
  const w = Math.min(bw - 4, 72);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className={s.chart}>
      <AxisY x0={L} x1={W - R} y0={H - B} y1={T} max={max} />
      {cats.map((c, i) => {
        const x0 = L + i * bw + (bw - w) / 2;
        let y = H - B;
        const marks = series.map((x, si) => {
          const h = ((H - B - T) * at(x.values, i)) / max;
          const top = si === series.length - 1, gap = si ? 2 : 0;
          const d = top ? barPath(x0, y - h, w, h - gap, 4, "up")
                        : h - gap > 0 ? `M${x0},${y}h${w}v${-(h - gap)}h${-w}Z` : "";
          y -= h;
          return d ? <path key={si} d={d} fill={`var(${x.color})`} /> : null;
        });
        const tip = `${c}: ` + series.map((x) => `${x.name} ${fmt(at(x.values, i))}`).join(" · ") + ` · total ${fmt(at(tot, i))}`;
        return (
          <g key={c}>
            {marks}
            <rect x={L + i * bw} y={T} width={bw} height={H - B - T} className={s.hit} data-tip={tip} />
            {i % every === 0 && <text x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle">{c}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function Lines({ cats, series, every = 5, labelEnds = true }: { cats: string[]; series: Series[]; every?: number; labelEnds?: boolean }) {
  const W = 560, H = 220, L = 44, R = labelEnds ? 70 : 10, T = 10, B = 26;
  const max = niceMax(Math.max(0, ...series.flatMap((x) => x.values)));
  const step = (W - L - R) / Math.max(cats.length - 1, 1);
  // The hover areas meet halfway and stop at the chart's edges: with two or three days they reached into the next card.
  const from = (i: number) => Math.max(0, L + (i - 0.5) * step), to = (i: number) => Math.min(W, L + (i + 0.5) * step);
  // Two or three points: a dot (8 across, in a 2 ring of the card) on each, so a short line still reads as days.
  const dots = cats.length <= 3;
  const X = (i: number) => L + i * step, Y = (v: number) => H - B - ((H - B - T) * v) / max;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className={s.chart}>
      <AxisY x0={L} x1={W - R} y0={H - B} y1={T} max={max} />
      {series.map((x) => (
        <g key={x.name}>
          <path d={x.values.map((v, i) => `${i ? "L" : "M"}${X(i)},${Y(v)}`).join("")} fill="none" stroke={`var(${x.color})`} strokeWidth={2} strokeLinejoin="round" />
          {dots && x.values.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={5} fill={`var(${x.color})`} stroke="var(--surface)" strokeWidth={2} />)}
          {labelEnds && x.values.length > 0 && <text x={X(cats.length - 1) + (dots ? 10 : 8)} y={Y(at(x.values, x.values.length - 1)) + 4} className={s.val}>{x.name}</text>}
        </g>
      ))}
      {cats.map((c, i) => (
        <g key={c}>
          {i % every === 0 && <text x={X(i)} y={H - 8} textAnchor="middle">{c}</text>}
          <rect x={from(i)} y={T} width={to(i) - from(i)} height={H - B - T} className={s.hit}
                data-tip={`${c}: ` + series.map((x) => `${x.name} ${fmt(at(x.values, i))}`).join(" · ")} />
        </g>
      ))}
    </svg>
  );
}

// show: how a row's number is written. The bars go by the numbers in rows.
export function HBars({ rows, color = "--s1", colors, show = fmt }: { rows: [string, number][]; color?: string; colors?: string[]; show?: (n: number) => string }) {
  const W = 560, rowH = 24, L = 130, R = 60, T = 4;
  const H = T + rows.length * rowH + 4;
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className={s.chart}>
      {rows.map(([name, v], i) => {
        const y = T + i * rowH, w = ((W - L - R) * v) / max;
        return (
          <g key={name}>
            <text x={L - 8} y={y + 15} textAnchor="end">{name}</text>
            {v > 0 && <path d={barPath(L, y + 4, Math.max(w, 2), rowH - 8, 4, "right")} fill={`var(${colors ? colors[i] : color})`} />}
            <text x={L + w + 6} y={y + 15} className={s.val}>{show(v)}</text>
            <rect x={0} y={y} width={W} height={rowH} className={s.hit} data-tip={`${name}: ${show(v)}`} />
          </g>
        );
      })}
      <line x1={L} x2={L} y1={T} y2={H - 4} stroke="var(--axis)" strokeWidth={1} />
    </svg>
  );
}

// One 100 % bar per row; segments in the series' order, labels inside when wide enough.
export function HStack({ rows, series }: { rows: [string, number[]][]; series: [string, string][] }) {
  const W = 560, rowH = 34, L = 90, R = 10, T = 4;
  const H = T + rows.length * rowH + 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className={s.chart}>
      {rows.map(([name, vals], i) => {
        const y = T + i * rowH, tot = vals.reduce((a, b) => a + b, 0);
        const lastIdx = vals.reduce((a, v, k) => (v > 0 ? k : a), 0);
        let x = L;
        return (
          <g key={name}>
            <text x={L - 8} y={y + 20} textAnchor="end">{name}</text>
            {tot > 0 && vals.map((v, si) => {
              const seg = series[si];
              if (v <= 0 || !seg) return null;
              const [segName, segColor] = seg;
              const w = ((W - L - R) * v) / tot, last = si === lastIdx, gw = last ? w : w - 2;
              const x0 = x;
              x += w;
              const pct = Math.round((100 * v) / tot);
              return (
                <g key={si}>
                  <path d={last ? barPath(x0, y + 6, gw, rowH - 12, 4, "right") : `M${x0},${y + 6}h${gw}v${rowH - 12}h${-gw}Z`} fill={`var(${segColor})`} />
                  {w > 44 && <text x={x0 + 6} y={y + 21} style={{ fill: "var(--on-bar)" }}>{pct}%</text>}
                  <rect x={x0} y={y} width={w} height={rowH} className={s.hit} data-tip={`${name}, ${segName}: ${fmt(v)} installs (${pct}%)`} />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
