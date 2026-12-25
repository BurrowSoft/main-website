// The page's words for a range: "today", "yesterday" or "last N days", never "1 days"; and which hours its days are by
// the reader's clock.
import { BALANCE_BANDS, OLD_BALANCE_BANDS, type Paws, type Range } from "./contract";

export function rangeWords(days: Range["days"]): { filter: string; title: string; nothing: string } {
  if (days === 1) return { filter: "Today", title: "today", nothing: "Nothing so far today." };
  if (days === "yesterday") return { filter: "Yesterday", title: "yesterday", nothing: "Nothing yesterday." };
  return { filter: `Last ${days} days`, title: `last ${days} days`, nothing: `Nothing in the last ${days} days.` };
}

// Paws people hold, a row for each group the function sent: "0 paws", "1–3", …, "14 or more".
export function balanceRows(balances: Paws["balances"]): [string, number][] {
  const bands: readonly string[] = "14+" in balances ? BALANCE_BANDS : OLD_BALANCE_BANDS;
  const n = new Map(Object.entries(balances));
  return bands.map((b) => [b === "0" ? "0 paws" : b.replace("-", "–").replace("+", " or more"), n.get(b) ?? 0]);
}

const DAY_MS = 86_400_000;

// The range is in UTC days, so by the reader's clock they start somewhere else, some of them on another date: this says
// when. Each moment is worked out by itself, since their clock can change in between. The browser's own time zone,
// unless a test gives one.
export function dayWords({ from, to, days }: Range, now: Date, timeZone?: string): string {
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  const on = (ms: number) => `${clock.format(ms)} on ${date.format(ms)}`;
  const start = (day: string) => Date.parse(`${day}T00:00:00Z`);
  const last = start(to);
  const starts = `Moodbow's day starts at ${clock.format(last)} your time.`;
  if (days === "yesterday") return `${starts} This is ${on(last)} to ${on(last + DAY_MS)}.`;
  if (days !== 1) return `${starts} This is everything since ${on(start(from))}.`;
  return `${starts} This is everything since ${date.format(last) === date.format(now) ? "then" : `${clock.format(last)} yesterday`}.`;
}
