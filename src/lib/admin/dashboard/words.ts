// The page's words for a range: "today", "yesterday" or "last N days", never "1 days"; and when its day starts (and
// ends) by the reader's clock.
import { BALANCE_BANDS, OLD_BALANCE_BANDS, type Paws, type Range } from "./contract";

export function rangeWords(days: Range["days"]): { filter: string; added: string; title: string; earned: string } {
  if (days === 1) return { filter: "Today", added: "today", title: "today", earned: "Paws earned today" };
  if (days === "yesterday") return { filter: "Yesterday", added: "yesterday", title: "yesterday", earned: "Paws earned yesterday" };
  return { filter: `Last ${days} days`, added: `in the last ${days} days`, title: `last ${days} days`, earned: `Paws earned, ${days} days` };
}

// Paws people hold, a row for each group the function sent: "0 paws", "1–3", …, "14 or more".
export function balanceRows(balances: Paws["balances"]): [string, number][] {
  const bands: readonly string[] = "14+" in balances ? BALANCE_BANDS : OLD_BALANCE_BANDS;
  const n = new Map(Object.entries(balances));
  return bands.map((b) => [b === "0" ? "0 paws" : b.replace("-", "–").replace("+", " or more"), n.get(b) ?? 0]);
}

const clock = (timeZone?: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });

// When the UTC day started on the reader's clock, and "yesterday" once their own date has moved on since then. The
// browser's own time zone, unless a test gives one. Swedish dates are YYYY-MM-DD, so an earlier one sorts first.
export function sinceWords(day: string, now: Date, timeZone?: string): string {
  const start = new Date(`${day}T00:00:00Z`);
  const date = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  return `since ${clock(timeZone).format(start)}${date.format(start) < date.format(now) ? " yesterday," : ""} your time`;
}

// Both ends of a whole UTC day on the reader's clock. Each is worked out by itself: their clock can change in between.
export function fromToWords(day: string, timeZone?: string): string {
  const start = Date.parse(`${day}T00:00:00Z`);
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  const at = (ms: number) => `${clock(timeZone).format(ms)} on ${date.format(ms)}`;
  return `from ${at(start)} to ${at(start + 86_400_000)}, your time`;
}
