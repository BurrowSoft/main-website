// The page's words for a range: "today", "yesterday" or "last N days", never "1 days"; and which hours its days are by
// the reader's clock.
import { BACK_FLOOR, BALANCE_BANDS, type BackAfter, type Clock, type ComeBack, OLD_BALANCE_BANDS, type Paws, type Range, offsetOf } from "./contract";

export function rangeWords(days: Range["days"]): { filter: string; title: string; nothing: string } {
  if (days === 1) return { filter: "Today", title: "today", nothing: "Nothing so far today." };
  if (days === "yesterday") return { filter: "Yesterday", title: "yesterday", nothing: "Nothing yesterday." };
  return { filter: `Last ${days} days`, title: `last ${days} days`, nothing: `Nothing in the last ${days} days.` };
}

// A number and the words after it: one set for 1, the other for the rest ("1 renewal is", "0 renewals are").
export const counted = (n: number, one: string, others: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : others}`;

// Paws people hold, a row for each group the function sent: "0 paws", "1–3", …, "14 or more".
export function balanceRows(balances: Paws["balances"]): [string, number][] {
  const bands: readonly string[] = "14+" in balances ? BALANCE_BANDS : OLD_BALANCE_BANDS;
  const n = new Map(Object.entries(balances));
  return bands.map((b) => [b === "0" ? "0 paws" : b.replace("-", "–").replace("+", " or more"), n.get(b) ?? 0]);
}

// A day's average, always with one decimal. One too small for that is "<0.1": "0.0" would say there was none.
export function average(n: number): string {
  const words = n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return n > 0 && words === "0.0" ? "<0.1" : words;
}

// A part of a whole, in whole percent. One too small for that is "<1%": "0%" would say there was none.
export function share(part: number, whole: number): string {
  const percent = Math.round((100 * part) / whole);
  return part > 0 && percent === 0 ? "<1%" : `${percent}%`;
}

// How many of the people who joined on these days came back so many days later, or why there's no number: too early to know,
// never a 0 for that, or too few people to say it. A day is known once its people are all old enough, so its number stays, and
// has a number if at least BACK_FLOOR joined on it. More days count together only those with a number, everyone in them once, so
// theirs can't give away what a day without one is hiding. null: nobody joined, so there's nothing to know.
export function cameBack(days: ComeBack[], after: BackAfter): { n: number; share: string } | "too early" | "too few" | null {
  const joined = days.filter((d) => d.new_users > 0);
  if (joined.length === 0) return null;
  const known = joined.filter((d) => d[`old_enough_${after}d` as const] === d.new_users);
  const shown = known.filter((d) => d.new_users >= BACK_FLOOR);
  if (shown.length === 0) return known.length < joined.length ? "too early" : "too few";
  const total = (count: (d: ComeBack) => number) => shown.reduce((a, d) => a + count(d), 0);
  const n = total((d) => d[`came_back_${after}d` as const]);
  return { n, share: share(n, total((d) => d.new_users)) };
}

const DAY_MS = 86_400_000;

// A day starts `offset` minutes before midnight UTC (no offset: the answer had no clock, and days are UTC). By the reader's
// clock that can be any hour, and another date: this says when. Each moment is worked out by itself, since their clock can
// change in between. The browser's own time zone, unless a test gives one.
export function dayWords({ from, to, days, offset }: Range & { offset?: number }, now: Date, timeZone?: string): string {
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  const on = (ms: number) => `${clock.format(ms)} on ${date.format(ms)}`;
  const start = (day: string) => Date.parse(`${day}T00:00:00Z`) - (offset ?? 0) * 60_000;
  const first = start(from), last = start(to), end = last + DAY_MS;
  const today = date.format(last) === date.format(now);
  // Their own midnight needs no hour, but only when it's true of every moment the line is about.
  const midnight = (ms: number) => clock.format(ms) === "00:00";
  if (offset !== undefined && midnight(first) && midnight(last)) {
    if (days === "yesterday" && midnight(end)) return `All of ${date.format(last)}, midnight to midnight.`;
    if (days !== "yesterday" && today) return days === 1 ? "Since midnight." : `Since ${date.format(first)}, today included.`;
  }
  const starts = `Moodbow's day starts at ${clock.format(last)} your time.`;
  if (days === "yesterday") return `${starts} This is ${on(last)} to ${on(end)}.`;
  if (days !== 1) return `${starts} This is everything since ${on(first)}.`;
  return `${starts} This is everything since ${today ? "then" : `${clock.format(last)} yesterday`}.`;
}

// For the app's own counters: a day has one stored number, so the days before the clock's first one stay UTC days, and
// those started at another hour of the owner's clock. Nothing when the range (from its first day) has none of them.
export function counterNote(first: string, clock: Clock | undefined): string {
  const offset = offsetOf(clock);
  if (offset === 0 || !clock?.from || first >= clock.from) return "";
  const from = Date.parse(clock.from);
  // The setting only has to look like a date. One that isn't counts as none: format() throws on 99 December, and 30 February
  // would be read as a day in March.
  if (Number.isNaN(from) || new Date(from).toISOString().slice(0, 10) !== clock.from) return "";
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(from);
  const hour = new Date(offset * 60_000).toISOString().slice(11, 16);
  return ` Follows your midnight from ${date} on. Earlier days ran from ${hour} to ${hour}.`;
}
