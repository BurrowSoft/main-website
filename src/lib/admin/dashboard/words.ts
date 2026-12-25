// The page's words for a range: "today" or "last N days", never "1 days"; and when its day starts by the reader's clock.
import type { Range } from "./contract";

export function rangeWords(days: Range["days"]): { filter: string; added: string; title: string; earned: string } {
  if (days === 1) return { filter: "Today", added: "today", title: "today", earned: "Paws earned today" };
  return { filter: `Last ${days} days`, added: `in the last ${days} days`, title: `last ${days} days`, earned: `Paws earned, ${days} days` };
}

// When the UTC day started on the reader's clock, and "yesterday" once their own date has moved on since then. The
// browser's own time zone, unless a test gives one. Swedish dates are YYYY-MM-DD, so an earlier one sorts first.
export function sinceWords(day: string, now: Date, timeZone?: string): string {
  const start = new Date(`${day}T00:00:00Z`);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(start);
  const date = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  return `since ${time}${date.format(start) < date.format(now) ? " yesterday," : ""} your time`;
}
