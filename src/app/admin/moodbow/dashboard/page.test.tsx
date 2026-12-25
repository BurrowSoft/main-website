// The page as the server sends it, with the made-up numbers: the days picked, then right now, and no total from one part
// in the other. One day has no empty chart, and nothing says "1 days".
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@/lib/admin/dashboard/contract";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));
// The made-up numbers, unless a test changes some of them.
const asIs = (d: Dashboard) => d;
let change = asIs;
vi.mock("@/lib/admin/dashboard/fixtures", async (original) => {
  const { dashboardFixture } = await original<typeof import("@/lib/admin/dashboard/fixtures")>();
  return { dashboardFixture: (req: Parameters<typeof dashboardFixture>[0]) => change(dashboardFixture(req)) };
});

beforeEach(() => {
  change = asIs;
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
// The page's two parts, by their headings.
const parts = (out: string) => {
  const [head = "", rest = ""] = out.split('<h2 id="days">');
  const [picked = "", now = ""] = rest.split('<h2 id="now">');
  return { head, picked, now };
};
const heading = (part: string) => part.slice(0, part.indexOf("</h2>"));
const titles = (part: string) => [...part.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
// Each tile as "title | number | small line".
const TILE = /<div[^>]*>([^<]*)<\/div><div[^>]*>([^<]*)<\/div><div[^>]*>([^<]*)<\/div><\/div>/g;
const tiles = (part: string) => [...part.matchAll(TILE)].map((m) => m.slice(1, 4));
const charts = (out: string) => out.match(/<svg [\s\S]*?<\/svg>/g) ?? [];
const circles = (out: string) => out.match(/<circle /g)?.length ?? 0;
const chosen = (out: string) => [...out.matchAll(/<a [^>]*aria-current="true"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

const oneDay = (day: string) => [`New people ${day}`, `Active people ${day}`, `Paws earned and spent ${day}`, `Pets people want (${day})`, `Plus started from a pet (${day})`, `First-run steps (${day})`, `App versions in use (${day})`];
const moreDays = (n: number) => ["New people per day", "Active people per day", "Paws earned and spent per day", `Pets people want (last ${n} days)`, `Plus started from a pet (last ${n} days)`, `First-run steps (last ${n} days)`, `App versions in use (last ${n} days)`];
const WEEKLY = "Weekly active and returning";
const NOW = ["Plus right now, by plan", "Plus right now, by store", "Pets owned, all so far", "Starter pet picks, all so far", "Paws people hold now", "Where people are, all accounts"];

describe("the two parts", () => {
  it.each([
    ["1", "Today", oneDay("today")],
    ["yesterday", "Yesterday", oneDay("yesterday")],
    ["3", "Last 3 days", moreDays(3)],
    ["7", "Last 7 days", [...moreDays(7), WEEKLY]],
    ["30", "Last 30 days", [...moreDays(30), WEEKLY]],
    ["90", "Last 90 days", [...moreDays(90), WEEKLY]],
  ])("days=%s: %s has only its own cards, and right now always the same six", async (days, name, cards) => {
    const { head, picked, now } = parts(await html(days));
    expect(heading(picked)).toBe(name);
    expect(titles(picked)).toEqual(cards);
    expect(heading(now)).toBe("Right now");
    expect(titles(now)).toEqual(NOW);
    expect(titles(head)).toEqual([]);
    expect(now).toContain("Totals up to this moment. The date you pick doesn&#x27;t change them.");
  });

  it("no total is among the days picked, and none of their numbers is under right now", async () => {
    // Each number of one part is 88,0.. and each of the other 99,0..
    let a = 0, b = 0;
    change = (d) => ({
      people: { ...d.people, accounts: { guest: ++b, email: ++b }, new_per_day: d.people.new_per_day.map((x) => ({ ...x, guest: ++a, email: ++a })) },
      activity: { active_per_day: d.activity.active_per_day.map((x) => ({ ...x, n: ++a })), per_week: d.activity.per_week.map((x) => ({ ...x, active: ++b, returning: ++b })) },
      plus: { plus_now: ++b, trialing: ++b, pending_cancel: ++b, by_plan: { yearly: ++b, monthly: ++b, other: ++b }, by_store: { play: ++b, apple: ++b, stripe: ++b }, in_store_grace: ++b, web_past_due: ++b },
      pets: { owned: d.pets.owned.map((x) => ({ ...x, n: ++b })), per_pet: d.pets.per_pet.map((x) => ({ ...x, wanted: ++a, plus_started: ++a })) },
      paws: { per_day: d.paws.per_day.map((x) => ({ ...x, earned: ++a, spent: ++a, gifted: ++a })), balances: { "0": ++b, "1-3": ++b, "4-6": ++b, "7-10": ++b, "11-13": ++b, "14+": ++b } },
      installs: { funnel: { first_open: ++a, checkin_done: ++a, checkin_skip: ++a, consent_shown: ++a, consent_continue: ++a, account_ok: ++a }, versions: d.installs.versions.map((x) => ({ ...x, n: ++a })) },
      countries: { ...d.countries, countries: d.countries.countries.map((x) => ({ ...x, n: ++b })) },
    });
    for (const days of ["1", "yesterday", "3"]) {
      a = 88_000;
      b = 99_000;
      const { picked, now } = parts(await html(days));
      expect(picked, days).toContain("88,0");
      expect(picked, days).not.toContain("99,0");
      expect(now, days).toContain("99,0");
      expect(now, days).not.toContain("88,0");
    }
  });

  it("before the browser says which hours: days are UTC, for every range", async () => {
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) expect(parts(await html(days)).picked, days).toContain("Days are UTC.</p>");
  });
});

describe("the tiles", () => {
  const few = (d: Dashboard): Dashboard => ({
    ...d,
    people: { ...d.people, accounts: { guest: 420, email: 61 }, new_per_day: d.people.new_per_day.map((x) => ({ ...x, guest: 12, email: 3 })) },
    activity: { active_per_day: d.activity.active_per_day.map((x, i) => ({ ...x, n: 7 + i })), per_week: d.activity.per_week.map((x) => ({ ...x, active: 1041, returning: 18 })) },
    plus: { ...d.plus, plus_now: 14, trialing: 2 },
    paws: { ...d.paws, per_day: d.paws.per_day.map((x) => ({ ...x, earned: 30, spent: 9 })) },
  });
  const NOW_TILES = [["People with an account", "481", "420 guests, 61 with email"], ["Plus", "14", "incl. 2 on a free trial"], ["Active this week", "1,041", "since Monday; 18 came back on 2+ days"]];

  it("Today: that day's people, and right now's totals", async () => {
    change = few;
    const { picked, now } = parts(await html("1"));
    expect(tiles(picked)).toEqual([["New people", "15", "12 guests, 3 with email"], ["Active people", "7", "checked in that day"], ["Paws earned", "30", "9 spent on pets"]]);
    expect(tiles(now)).toEqual(NOW_TILES);
  });

  it("more days: all of them together, and the active people of a day on average, rounded", async () => {
    change = (d) => {
      const f = few(d);
      return { ...f, activity: { ...f.activity, active_per_day: f.activity.active_per_day.map((x, i) => ({ ...x, n: [7, 8, 11][i] ?? 0 })) } };
    };
    const { picked, now } = parts(await html("3"));
    expect(tiles(picked)).toEqual([["New people", "45", "36 guests, 9 with email"], ["Active people per day", "9", "on average"], ["Paws earned", "90", "27 spent on pets"]]);
    expect(tiles(now)).toEqual(NOW_TILES);
  });

  it("one guest is one guest", async () => {
    change = (d) => ({ ...d, people: { ...d.people, new_per_day: d.people.new_per_day.map((x) => ({ ...x, guest: 1, email: 0 })) } });
    expect(tiles(parts(await html("1")).picked)[0]).toEqual(["New people", "1", "1 guest, 0 with email"]);
  });

  it("Yesterday: no week, on any day, since its answer ends before today", async () => {
    for (const now of ["2026-12-25T09:00:00Z", "2026-12-28T09:00:00Z"]) {
      vi.setSystemTime(new Date(now));
      const out = await html("yesterday");
      expect(out, now).not.toContain("Active this week");
      expect(tiles(parts(out).now).map((t) => t[0]), now).toEqual(["People with an account", "Plus"]);
    }
  });

  it("this week for every range that ends today, on a Monday too", async () => {
    vi.setSystemTime(new Date("2026-12-28T09:00:00Z"));
    change = (d) => ({ ...d, activity: { ...d.activity, per_week: d.activity.per_week.map((x) => ({ ...x, active: x.week === "2026-12-28" ? 5 : 900, returning: 0 })) } });
    for (const days of ["1", "3", "7", "30", "90"]) expect(tiles(parts(await html(days)).now)[2], days).toEqual(["Active this week", "5", "since Monday; 0 came back on 2+ days"]);
  });
});

describe("a card with nothing to draw", () => {
  const none = (d: Dashboard): Dashboard => ({
    ...d,
    people: { ...d.people, new_per_day: d.people.new_per_day.map((x) => ({ ...x, guest: 0, email: 0 })) },
    activity: { active_per_day: d.activity.active_per_day.map((x) => ({ ...x, n: 0 })), per_week: d.activity.per_week.map((x) => ({ ...x, active: 0, returning: 0 })) },
    pets: { owned: [], per_pet: d.pets.per_pet.map((x) => ({ ...x, wanted: 0, plus_started: 0 })) },
    paws: { ...d.paws, per_day: d.paws.per_day.map((x) => ({ ...x, earned: 0, spent: 0 })) },
    installs: { funnel: { first_open: 0, checkin_done: 0, checkin_skip: 0, consent_shown: 0, consent_continue: 0, account_ok: 0 }, versions: [] },
  });

  it.each([
    ["1", "Nothing so far today.", 7],
    ["yesterday", "Nothing yesterday.", 7],
    ["7", "Nothing in the last 7 days.", 8],
  ])("days=%s: every card says %s, with no chart, colours or table", async (days, words, cards) => {
    change = none;
    const { picked, now } = parts(await html(days));
    expect(picked.split(`>${words}</p>`).length - 1).toBe(cards);
    expect(charts(picked)).toHaveLength(0);
    expect(picked).not.toContain("<details");
    // Right now, the two lists of pets are empty; the plans, the stores, the paws and the countries aren't.
    expect(now.split(">Nothing so far.</p>").length - 1).toBe(2);
    expect(charts(now)).toHaveLength(4);
  });

  it("one empty card leaves the others as they are", async () => {
    change = (d) => ({ ...d, pets: { ...d.pets, per_pet: [] } });
    const { picked } = parts(await html("1"));
    expect(picked.split(">Nothing so far today.</p>").length - 1).toBe(2);
    expect(charts(picked)).toHaveLength(5);
  });
});

describe("the dashboard's ranges", () => {
  it("Today: every chart draws something, the words say today, and nothing says 1 days", async () => {
    const out = await html("1");
    expect(charts(out)).toHaveLength(13);
    for (const c of charts(out)) expect(c).toMatch(/<path d="M[^"]*[VHLvh]/);
    // A line of one point is a path with only its M, which draws nothing.
    expect(out).not.toMatch(/ d="M[^A-Za-z"]*"/);
    expect(circles(out)).toBe(0);
    for (const row of ["Guest", "With email", "Checked in", "Earned", "Spent", "0 paws", "7–10", "14 or more"]) expect(out).toContain(`data-tip="${row}: `);
    expect(out).not.toMatch(/\b1 days/);
    expect(chosen(out)).toEqual(["Today", "All platforms"]);
  });

  it("Yesterday: the UTC day before today, drawn like Today, and today is only said where it means now", async () => {
    const out = await html("yesterday");
    expect(charts(out)).toHaveLength(13);
    for (const c of charts(out)) expect(c).toMatch(/<path d="M[^"]*[VHLvh]/);
    expect(out).not.toMatch(/ d="M[^A-Za-z"]*"/);
    expect(circles(out)).toBe(0);
    expect(out).toContain("<td>2026-12-24</td>");
    expect(out).not.toContain("2026-12-25");
    // The filter, and the two cards about how things stand now.
    expect([...out.matchAll(/[\w ]*\btoday\b/gi)].map((m) => m[0])).toEqual(["Today", "A snapshot of today", "Accounts by their paws balance today"]);
    expect(chosen(out)).toEqual(["Yesterday", "All platforms"]);
  });

  it("the last 3 days: the charts stay, with a dot on each day", async () => {
    const out = await html("3");
    // Active people (3) and paws earned and spent (3 + 3).
    expect(circles(out)).toBe(9);
    expect(chosen(out)).toEqual(["Last 3 days", "All platforms"]);
  });

  it("the filters are in order, and with none (or an unknown one) it's 30 days, as before", async () => {
    for (const days of [undefined, "2"]) {
      const out = await html(days);
      expect([...out.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]).slice(0, 6)).toEqual(["Today", "Yesterday", "Last 3 days", "Last 7 days", "Last 30 days", "Last 90 days"]);
      expect(chosen(out)).toEqual(["Last 30 days", "All platforms"]);
      expect(circles(out)).toBe(0);
    }
  });
});
