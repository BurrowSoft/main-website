// Server-rendered charts in plain HTML: their text is 11 px at every width (UX, 25 Dec; as whole SVG drawings it shrank
// with them, to about 6 px on a phone). Only a line itself is an SVG path, stretched over its plot. The dataviz skill's
// marks: thin bars with a 4 px rounded data end, 2 px lines, a 2 px gap between stacked fills, recessive grid. Colours are
// CSS variables (--s1..--s4 categorical in the validated order, --o1..--o4 the ordinal ramp) in dashboard.module.css.
// Hover text is a data-tip attribute; tip.tsx shows it. CSP: the admin middleware's style-src has 'unsafe-inline',
// so the few style={} attributes here are allowed; no script is inline.
import type { ReactNode } from "react";
import { BACK_AFTER, type ComeBack } from "@/lib/admin/dashboard/contract";
import { cameBack, counted } from "@/lib/admin/dashboard/words";
import s from "./dashboard.module.css";

export const fmt = (n: number) => n.toLocaleString("en-US");
const at = (xs: number[], i: number): number => xs[i] ?? 0;
const pc = (n: number) => `${Number(n.toFixed(3))}%`;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return v;
}

export type Series = { name: string; color: string; values: number[] };

// empty: there's nothing to draw, and these words say so in the chart's place.
export function Card(props: { title: string; sub: string; src: ReactNode; legend?: [string, string][]; empty?: string;
                              table?: { head: string[]; rows: (string | number)[][] }; wide?: boolean; children: ReactNode }) {
  return (
    <section className={props.wide ? `${s.card} ${s.wide}` : s.card}>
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

// The box the columns and the lines are drawn in: four rules over the axis, their numbers on its left. A screen reader
// skips it and has the numbers in the card's table.
function Plot({ max, ends = false, children }: { max: number; ends?: boolean; children: ReactNode }) {
  return (
    <div className={s.chart} data-chart aria-hidden="true">
      <div className={ends ? `${s.plot} ${s.ends}` : s.plot}>
        <div className={s.area}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={i ? s.rule : s.axis} style={{ bottom: pc(25 * i) }}><span className={s.tick}>{fmt((max / 4) * i)}</span></div>
          ))}
          {children}
        </div>
      </div>
    </div>
  );
}

// Every nth name under the plot. In a very narrow card (a 320 px phone) every second one of those is left out.
function Below({ cats, i, every, left }: { cats: string[]; i: number; every: number; left?: string }) {
  if (i % every) return null;
  const spare = cats.length / every > 4 && (i / every) % 2 === 1;
  return <span className={spare ? `${s.below} ${s.spare}` : s.below} style={left ? { left } : undefined}>{cats[i]}</span>;
}

export function VStack({ cats, series, every = 5 }: { cats: string[]; series: Series[]; every?: number }) {
  // Every value read goes through at(): the repo's tsconfig has noUncheckedIndexedAccess.
  const tot = cats.map((_, i) => series.reduce((a, x) => a + at(x.values, i), 0));
  const max = niceMax(Math.max(0, ...tot));
  return (
    <Plot max={max}>
      <div className={s.cols}>
        {cats.map((c, i) => (
          <div key={c} className={s.col} data-tip={`${c}: ` + series.map((x) => `${x.name} ${fmt(at(x.values, i))}`).join(" · ") + ` · total ${fmt(at(tot, i))}`}>
            {series.map((x) => at(x.values, i) > 0 && <i key={x.name} style={{ height: pc((100 * at(x.values, i)) / max), background: `var(${x.color})` }} />)}
            <Below cats={cats} i={i} every={every} />
          </div>
        ))}
      </div>
    </Plot>
  );
}

export function Lines({ cats, series, every = 5, labelEnds = true }: { cats: string[]; series: Series[]; every?: number; labelEnds?: boolean }) {
  const max = niceMax(Math.max(0, ...series.flatMap((x) => x.values)));
  const step = 100 / Math.max(cats.length - 1, 1);
  // Two or three points: a dot (8 across, in a 2 ring of the card) on each, so a short line still reads as days.
  const dots = cats.length <= 3;
  // Both in hundredths of the plot, the height from the axis up.
  const X = (i: number) => i * step, Y = (v: number) => (100 * v) / max;
  return (
    <Plot max={max} ends={labelEnds}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={s.lines}>
        {series.map((x) => (
          <path key={x.name} d={x.values.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(2)},${(100 - Y(v)).toFixed(2)}`).join("")} fill="none"
                stroke={`var(${x.color})`} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {dots && series.map((x) => x.values.map((v, i) => <i key={`${x.name} ${i}`} className={s.dot} data-dot style={{ left: pc(X(i)), bottom: pc(Y(v)), background: `var(${x.color})` }} />))}
      {labelEnds && series.map((x) => x.values.length > 0 && <span key={x.name} className={s.end} style={{ bottom: pc(Y(at(x.values, x.values.length - 1))) }}>{x.name}</span>)}
      {/* The hover areas meet halfway and stop at the plot's own margins, so none reaches into the next card. */}
      {cats.map((c, i) => (
        <div key={c} className={s.day} style={{ left: `max(-44px, ${pc(X(i - 0.5))})`, right: `max(-1 * var(--right), ${pc(100 - X(i + 0.5))})` }}
             data-tip={`${c}: ` + series.map((x) => `${x.name} ${fmt(at(x.values, i))}`).join(" · ")} />
      ))}
      {cats.map((c, i) => <Below key={c} cats={cats} i={i} every={every} left={pc(X(i))} />)}
    </Plot>
  );
}

// show: how a row's number is written. The bars go by the numbers in rows. A long list (every pet, every country) has smaller
// rows, in two columns where the card is wide enough: down the first one, then the second, all bars to one scale.
export function HBars({ rows, color = "--s1", colors, show = fmt }: { rows: [string, number][]; color?: string; colors?: string[]; show?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className={rows.length > 12 ? `${s.chart} ${s.many}` : s.chart} data-chart>
      {rows.map(([name, v], i) => (
        <div key={name} className={s.bar} data-tip={`${name}: ${show(v)}`}>
          <span className={s.name}>{name}</span>
          {/* The longest bar leaves 60 px for its number. */}
          <span className={s.track}>
            {v > 0 && <i style={{ width: `calc((100% - 60px) * ${v / max})`, background: `var(${colors ? colors[i] : color})` }} />}
            <span className={s.val}>{show(v)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// The new people who came back: a table, not a drawing, with a row for each day, the newest first, and the average of all of
// them under it (one day has none: it would say the same twice). More than a month: the days before the last 30 are behind one
// closed line, in the same columns.
export function BackTable({ days }: { days: ComeBack[] }) {
  const rows = [...days].reverse();
  const shown = rows.length > 31 ? rows.slice(0, 30) : rows, before = rows.slice(shown.length);
  const cell = (of: ComeBack[], after: (typeof BACK_AFTER)[number], average = false) => {
    const back = cameBack(of, after);
    if (back === null) return <td key={after}>–</td>;
    if (typeof back === "string") return <td key={after} className={s.noNumber}>{back}</td>;
    return <td key={after}>{average ? back.share : `${fmt(back.n)} (${back.share})`}</td>;
  };
  const table = (name: string, part: ComeBack[], average: boolean) => (
    <table className={s.back} aria-label={name}>
      <thead><tr><th scope="col">Day</th><th scope="col">New</th>{BACK_AFTER.map((n) => <th key={n} scope="col">{`${counted(n, "day", "days")} later`}</th>)}</tr></thead>
      <tbody>{part.map((d) => <tr key={d.day}><th scope="row">{d.day.slice(5)}</th><td>{fmt(d.new_users)}</td>{BACK_AFTER.map((n) => cell([d], n))}</tr>)}</tbody>
      {average && <tfoot><tr><th scope="row" colSpan={2}>Average of the days shown</th>{BACK_AFTER.map((n) => cell(rows, n, true))}</tr></tfoot>}
    </table>
  );
  return (
    <div className={s.chart} data-chart>
      {table("New people who came back, by day", shown, rows.length > 1)}
      {before.length > 0 && (
        <details className={s.before}>
          <summary>{`The ${counted(before.length, "day", "days")} before`}</summary>
          {table("The days before", before, false)}
        </details>
      )}
    </div>
  );
}

// A list with its numbers in columns: a name, then a number or words already written for each other column. bar: the rows have a
// bar too, by that column. Past `most` rows, the rest are behind one closed line, in the same columns and to the same scale.
export function ListTable({ name, head, rows, bar, most = 15 }: { name: string; head: string[]; rows: [string, ...(number | string)[]][]; bar?: number; most?: number }) {
  const size = (r: (number | string)[]) => (bar === undefined ? 0 : Number(r[bar]));
  const max = Math.max(1, ...rows.map(size));
  const shown = rows.length > most + 1 ? rows.slice(0, most) : rows, rest = rows.slice(shown.length);
  const table = (label: string, part: typeof rows) => (
    <table className={bar === undefined ? s.list : `${s.list} ${s.withBar}`} aria-label={label}>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>
        {part.map(([first, ...others]) => (
          <tr key={first}>
            <th scope="row">
              <span>{first}</span>
              {bar !== undefined && <i aria-hidden="true" style={{ width: pc((100 * size([first, ...others])) / max), background: "var(--s1)" }} />}
            </th>
            {others.map((x, i) => <td key={head[i + 1]}>{typeof x === "number" ? fmt(x) : x}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className={s.chart} data-chart>
      <h4>{name}</h4>
      {table(name, shown)}
      {rest.length > 0 && (
        <details className={s.before}>
          <summary>{`The other ${fmt(rest.length)}`}</summary>
          {table(`${name}: the others`, rest)}
        </details>
      )}
    </div>
  );
}

// One 100 % bar per row; segments in the series' order, each with its share inside when it's wide enough.
export function HStack({ rows, series }: { rows: [string, number[]][]; series: [string, string][] }) {
  return (
    <div className={s.chart} data-chart aria-hidden="true">
      {rows.map(([name, vals]) => {
        const tot = vals.reduce((a, b) => a + b, 0);
        return (
          <div key={name} className={s.stack}>
            <span className={s.name}>{name}</span>
            <span className={s.segs}>
              {vals.map((v, si) => {
                const seg = series[si];
                if (v <= 0 || !seg) return null;
                const [segName, segColor] = seg;
                const share = Math.round((100 * v) / tot);
                return (
                  <span key={segName} className={s.seg} style={{ flexGrow: v }} data-tip={`${name}, ${segName}: ${counted(v, "install", "installs")} (${share}%)`}>
                    <i style={{ background: `var(${segColor})` }}><span className={s.share}>{share}%</span></i>
                  </span>
                );
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}
