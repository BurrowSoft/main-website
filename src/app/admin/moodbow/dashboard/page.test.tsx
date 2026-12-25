// The page as the server sends it, with the made-up numbers: Today has no empty chart and never says "1 days".
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));

beforeEach(() => {
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  // A Friday: today and the last 3 days are in one week.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T09:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const html = async (days?: string) => renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({ days }) }));
const charts = (out: string) => out.match(/<svg [\s\S]*?<\/svg>/g) ?? [];
const circles = (out: string) => out.match(/<circle /g)?.length ?? 0;
const chosen = (out: string) => [...out.matchAll(/<a [^>]*aria-current="true"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

describe("the dashboard's ranges", () => {
  it("Today: every chart draws something, the words say today, and nothing says 1 days", async () => {
    const out = await html("1");
    expect(charts(out)).toHaveLength(14);
    for (const c of charts(out)) expect(c).toMatch(/<path d="M[^"]*[VHLvh]/);
    // A line of one point is a path with only its M, which draws nothing.
    expect(out).not.toMatch(/ d="M[^A-Za-z"]*"/);
    expect(circles(out)).toBe(0);
    for (const words of ["New people today", "Active people today", "Paws earned and spent today", "Paws earned today", "Pets people want (today)", "First-run steps (today)"]) expect(out).toContain(words);
    for (const row of ["Guest", "With email", "Checked in", "Earned", "Spent", "Active that week"]) expect(out).toContain(`data-tip="${row}: `);
    expect(out).toMatch(/\+[0-9]+ today</);
    expect(out).toContain("Today so far.");
    expect(out).not.toMatch(/\b1 days/);
    expect(chosen(out)).toEqual(["Today", "All platforms"]);
  });

  it("the last 3 days: the charts stay, with a dot on each day", async () => {
    const out = await html("3");
    // Active people (3) and paws earned and spent (3 + 3); the one week is bars.
    expect(circles(out)).toBe(9);
    for (const words of ["New people per day", "in the last 3 days", "Paws earned, 3 days", "Pets people want (last 3 days)"]) expect(out).toContain(words);
    expect(out).not.toContain("Today so far");
    expect(chosen(out)).toEqual(["Last 3 days", "All platforms"]);
  });

  it("the filters are in order, and with none (or an unknown one) it's 30 days, as before", async () => {
    for (const days of [undefined, "2"]) {
      const out = await html(days);
      expect([...out.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]).slice(0, 5)).toEqual(["Today", "Last 3 days", "Last 7 days", "Last 30 days", "Last 90 days"]);
      expect(chosen(out)).toEqual(["Last 30 days", "All platforms"]);
      expect(circles(out)).toBe(0);
    }
  });
});
