// The page as the server sends it, with the made-up numbers: the days picked, then the all-time totals behind a closed line,
// and no number from one part in the other. One day has no empty chart, and nothing says "1 days".
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { remembered } from "@/lib/admin/dashboard/client";
import type { Clock, ComeBack, DashRequest, Dashboard } from "@/lib/admin/dashboard/contract";
import { dashboardFixture } from "@/lib/admin/dashboard/fixtures";
import { PET_NAMES } from "@/lib/admin/dashboard/pets";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));
// The made-up numbers, unless a test changes some of them.
const asIs = (d: Dashboard) => d;
let change = asIs;
// false: the answer as it is before the clock, without it and the keys that came with it or after it.
let ownerDay = false;
vi.mock("@/lib/admin/dashboard/fixtures", async (original) => {
  const { dashboardFixture } = await original<typeof import("@/lib/admin/dashboard/fixtures")>();
  // Without the shop and the game: their cards have test files of their own (shop.test.tsx, game.test.tsx).
  return { dashboardFixture: (req: Parameters<typeof dashboardFixture>[0]) => change({ ...dashboardFixture(req, ownerDay), shop: undefined, adventure: undefined }) };
});

beforeEach(() => {
  change = asIs;
  ownerDay = false;
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  // A Friday: today and the last 3 days are in one week.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T09:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// Without the game's two cards, which are always there.
const html = async (days?: string, platform?: string) => renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({ days, platform }) })).replace(/<section[^>]*><h3>The pet adventure[\s\S]*?<\/section>/g, "");
// The page's two parts: the days picked, and what's in the all-time totals (now). Those are one closed <details>, with the
// footer right after it: opened, or in another place, there is no second part here.
const TOTALS = /<details class="[^"]*"><summary><h2>All-time totals<\/h2><\/summary>/;
const parts = (out: string) => {
  const [head = "", rest = ""] = out.split('<h2 id="days">');
  const [picked = "", last = ""] = rest.split(TOTALS);
  const [now = "", footer] = last.split("</details><footer ");
  return { head, picked, now: footer === undefined ? "" : now };
};
const heading = (part: string) => part.slice(0, part.indexOf("</h2>"));
const titles = (part: string) => [...part.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
// Each tile as "title | number | small line".
const TILE = /<div[^>]*>([^<]*)<\/div><div[^>]*>([^<]*)<\/div><div[^>]*>([^<]*)<\/div><\/div>/g;
const tiles = (part: string) => [...part.matchAll(TILE)].map((m) => m.slice(1, 4));
// Each chart's own markup: a card has its source line right after its chart.
const charts = (out: string) => out.match(/data-chart[\s\S]*?>Source: /g) ?? [];
// A bar, a column or a dot in its colour, or a line that goes somewhere.
const DRAWN = /<i [^>]*background:var\(--|<path d="M[^"]*L/;
const dots = (out: string) => out.match(/data-dot/g)?.length ?? 0;
const chosen = (out: string) => [...out.matchAll(/<a [^>]*aria-current="true"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

const oneDay = (day: string) => [`New people ${day}`, `Active people ${day}`, `Pets people want (${day})`, `Paws earned, given and spent ${day}`, `Plus started from a pet (${day})`, `First-run steps (${day})`, `App versions in use (${day})`];
const moreDays = (n: number) => ["New people per day", "Active people per day", `Pets people want (last ${n} days)`, "Paws earned, given and spent per day", `Plus started from a pet (last ${n} days)`, `First-run steps (last ${n} days)`, `App versions in use (last ${n} days)`];
const WEEKLY = "Weekly active and returning";
// The one card that is a table itself: nothing is drawn in it, and it has no second table to open.
const BACK = "New people who came back";
const NOW = ["Plus right now, by plan", "Plus right now, by store", "Pets owned, all so far", "Starter pet picks, all so far", "Paws people hold now", "Where people are, all accounts"];

describe("the two parts", () => {
  it.each([
    ["1", "Today", oneDay("today")],
    ["yesterday", "Yesterday", oneDay("yesterday")],
    ["3", "Last 3 days", moreDays(3)],
    ["7", "Last 7 days", [...moreDays(7), WEEKLY]],
    ["30", "Last 30 days", [...moreDays(30), WEEKLY]],
    ["90", "Last 90 days", [...moreDays(90), WEEKLY]],
  ])("days=%s: %s has only its own cards, and the all-time totals, closed and last, always the same six", async (days, name, cards) => {
    const out = await html(days);
    const { head, picked, now } = parts(out);
    expect(heading(picked)).toBe(name);
    expect(titles(picked)).toEqual(cards);
    expect(titles(now)).toEqual(NOW);
    expect(titles(head)).toEqual([]);
    expect(now).toMatch(/^<p[^>]*>Totals up to this moment\. The date you pick doesn&#x27;t change them\.<\/p>/);
    expect(out).not.toContain("Right now");
    expect(out).not.toMatch(/<details[^>]* open/);
  });

  it("another range or platform never keeps the totals open, even if a filter stops being a whole new page", async () => {
    // What React goes by: with another key it's another element, and that one is closed.
    const key = async (days: string, platform?: string): Promise<unknown> => {
      const page = await DashboardPage({ searchParams: Promise.resolve({ days, platform }) });
      const body = page.props.children[1];
      return body.type(body.props).props.children.find((part: { type: unknown }) => part.type === "details").key;
    };
    const keys = new Set<unknown>();
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) for (const platform of [undefined, "android", "ios"]) keys.add(await key(days, platform));
    expect(keys.size).toBe(18);
  });

  it("no total is among the days picked, and none of their numbers is in the all-time totals", async () => {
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
    paws: { ...d.paws, per_day: d.paws.per_day.map((x) => ({ ...x, earned: 30, spent: 9, gifted: 3 })) },
  });
  const NOW_TILES = [["People with an account", "481", "420 guests, 61 with email"], ["Plus", "14", "incl. 2 on a free trial"], ["Active this week", "1,041", "since Monday; 18 came back on 2+ days"]];

  it("Today: that day's people and paws, and the totals", async () => {
    change = few;
    const { picked, now } = parts(await html("1"));
    expect(tiles(picked)).toEqual([["New people", "15", "12 guests, 3 with email"], ["Active people", "7", "checked in that day"], ["Paws earned", "30", "3 given, 9 spent"]]);
    expect(tiles(now)).toEqual(NOW_TILES);
  });

  it("more days: all of them together, and the active people of a day on average, rounded", async () => {
    change = (d) => {
      const f = few(d);
      return { ...f, activity: { ...f.activity, active_per_day: f.activity.active_per_day.map((x, i) => ({ ...x, n: [7, 8, 11][i] ?? 0 })) } };
    };
    const { picked, now } = parts(await html("3"));
    expect(tiles(picked)).toEqual([["New people", "45", "36 guests, 9 with email"], ["Active people per day", "9", "on average"], ["Paws earned", "90", "9 given, 27 spent"]]);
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
    paws: { ...d.paws, per_day: d.paws.per_day.map((x) => ({ ...x, earned: 0, spent: 0, gifted: 0 })) },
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
    // In the totals, the two lists of pets are empty; the plans, the stores, the paws and the countries aren't.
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
    for (const c of charts(out)) expect(c).toMatch(DRAWN);
    // A line of one point is a path with only its M, which draws nothing.
    expect(out).not.toMatch(/ d="M[^A-Za-z"]*"/);
    expect(dots(out)).toBe(0);
    for (const row of ["Guest", "With email", "Checked in", "Earned", "Given", "Spent", "0 paws", "7–10", "14 or more"]) expect(out).toContain(`data-tip="${row}: `);
    expect(out).not.toMatch(/\b1 days/);
    expect(chosen(out)).toEqual(["Today", "All platforms"]);
  });

  it("Yesterday: the UTC day before today, drawn like Today, and today is only said where it means now", async () => {
    const out = await html("yesterday");
    expect(charts(out)).toHaveLength(13);
    for (const c of charts(out)) expect(c).toMatch(DRAWN);
    expect(out).not.toMatch(/ d="M[^A-Za-z"]*"/);
    expect(dots(out)).toBe(0);
    expect(out).toContain("<td>2026-12-24</td>");
    expect(out).not.toContain("2026-12-25");
    // The filter, and the two cards about how things stand now.
    expect([...out.matchAll(/[\w ]*\btoday\b/gi)].map((m) => m[0])).toEqual(["Today", "A snapshot of today", "Accounts by their paws balance today"]);
    expect(chosen(out)).toEqual(["Yesterday", "All platforms"]);
  });

  it("the last 3 days: the charts stay, with a dot on each day", async () => {
    const out = await html("3");
    // Active people (3) and paws earned, given and spent (3 each).
    expect(dots(out)).toBe(12);
    expect(chosen(out)).toEqual(["Last 3 days", "All platforms"]);
  });

  it("the filters are in order, and with none (or an unknown one) it's 30 days, as before", async () => {
    for (const days of [undefined, "2"]) {
      const out = await html(days);
      expect([...out.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]).slice(0, 6)).toEqual(["Today", "Yesterday", "Last 3 days", "Last 7 days", "Last 30 days", "Last 90 days"]);
      expect(chosen(out)).toEqual(["Last 30 days", "All platforms"]);
      expect(dots(out)).toBe(0);
    }
  });

  it("Today is the UTC day up to midnight UTC, whatever day it is for the reader", async () => {
    vi.setSystemTime(new Date("2026-12-25T16:00:00Z"));
    const out = await html("1");
    expect(out).toContain("<td>2026-12-25</td>");
    expect(out).not.toContain("2026-12-26");
  });
});

// One card, whole: a section of its own with no other in it.
const card = (out: string, title: string) => {
  const at = out.indexOf(`<h3>${title}</h3>`);
  return at < 0 ? "" : out.slice(out.lastIndexOf("<section", at), out.indexOf("</section>", at));
};
// Its text under the title, and its rows as "name: number".
const text = (part: string) => part.match(/<\/h3><p[^>]*>([^<]*)<\/p>/)?.[1];
const tips = (part: string) => [...part.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1]);

// Everything above is the page before the clock. This is the page with it (UTC+9 in the made-up answer), the numbers that
// came with it, and the four keys that came after it.
describe("with the owner's day", () => {
  beforeEach(() => {
    ownerDay = true;
  });
  // The page's server remembers the clock: each test starts as a new server.
  afterEach(() => {
    vi.unstubAllGlobals();
    remembered.offset = 0;
  });

  const oneDay = (day: string) => [`New people ${day}`, `Where new people are (${day})`, BACK, `Active people ${day}`, `Where active people are (${day})`, `Starter pet picks (${day})`, `Pets people got with paws (${day})`, `Pets in use (${day})`, `Pets people want (${day})`, `Paws earned, given and spent ${day}`, `Paws active people hold (${day})`, `Free trials started (${day}), by plan`, `Free trials started (${day}), by store`, `Plus started from a pet (${day})`, `First-run steps (${day})`, `App versions in use (${day})`];
  const moreDays = (n: number) => ["New people per day", `Where new people are (last ${n} days)`, BACK, "Active people per day", `Where active people are (last ${n} days)`, `Starter pet picks (last ${n} days)`, `Pets people got with paws (last ${n} days)`, `Pets in use per day (last ${n} days)`, `Pets people want (last ${n} days)`, "Paws earned, given and spent per day", `Paws active people hold (last ${n} days)`, `Free trials started (last ${n} days), by plan`, `Free trials started (last ${n} days), by store`, `Plus started from a pet (last ${n} days)`, `First-run steps (last ${n} days)`, `App versions in use (last ${n} days)`];

  it.each([
    ["1", "Active people", oneDay("today")],
    ["yesterday", "Active people", oneDay("yesterday")],
    ["3", "Active people per day", moreDays(3)],
    ["7", "Active people per day", [...moreDays(7), WEEKLY]],
    ["30", "Active people per day", [...moreDays(30), WEEKLY]],
    ["90", "Active people per day", [...moreDays(90), WEEKLY]],
  ])("days=%s: every card and tile in its place, each with its chart and table but the one that is a table, and the totals as they were", async (days, people, cards) => {
    const out = await html(days);
    const { picked, now } = parts(out);
    expect(out).not.toMatch(/<details[^>]* open/);
    expect(charts(picked)).toHaveLength(cards.length);
    expect(picked.split("<summary>Table view</summary>")).toHaveLength(cards.length);
    expect(card(picked, BACK)).not.toContain("Table view");
    expect(titles(picked)).toEqual(cards);
    expect(tiles(picked).map((t) => t[0])).toEqual(["New people", people, "Paws earned", "Free trials started"]);
    expect(titles(now)).toEqual(NOW);
    expect(tiles(now).map((t) => t[0])).toEqual(["People with an account", "Plus", ...(days === "yesterday" ? [] : ["Active this week"])]);
    for (const c of charts(picked).filter((c) => c !== charts(card(picked, BACK))[0])) expect(c).toMatch(DRAWN);
  });

  it("the days are the owner's: at 01:00 on the 26th there, Today is the 26th, and the next view is the same", async () => {
    vi.setSystemTime(new Date("2026-12-25T16:00:00Z"));
    const today = await html("1");
    expect(today).toContain("<td>2026-12-26</td>");
    expect(today).not.toContain("2026-12-25");
    expect(await html("1")).toBe(today);
    const yesterday = await html("yesterday");
    expect(yesterday).toContain("<td>2026-12-25</td>");
    expect(yesterday).not.toContain("2026-12-26");
  });

  it("the second request fails: the page says so, and draws nothing of the first answer", async () => {
    vi.setSystemTime(new Date("2026-12-25T16:00:00Z"));
    vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "");
    vi.stubEnv("ADMIN_SUGGESTIONS_URL_MOODBOW", "https://example-ref.supabase.co");
    vi.stubEnv("ADMIN_SUGGESTIONS_KEY_MOODBOW", "k".repeat(40));
    const asked: DashRequest[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const req = JSON.parse(String(init.body)) as DashRequest;
      asked.push(req);
      if (asked.length > 1) throw new TypeError("fetch failed");
      return new Response(JSON.stringify(dashboardFixture(req)), { status: 200 });
    });
    const out = await html("1");
    expect(asked.map((r) => r.to)).toEqual(["2026-12-25", "2026-12-26"]);
    expect(out).toContain("Moodbow didn&#x27;t answer. Please try again in a minute.</p>");
    expect(titles(out)).toEqual([]);
    expect(chosen(out)).toEqual(["Today", "All platforms"]);
  });

  it("before the browser says which hours: an empty line, and UTC is said nowhere", async () => {
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
      const { picked } = parts(await html(days));
      expect(picked, days).toMatch(/<\/h2><p[^>]*>\u00a0<\/p>/);
      expect(picked, days).not.toContain("UTC");
    }
  });

  it("a clock at UTC: that line is true, so it stays", async () => {
    change = (d) => ({ ...d, people: { ...d.people, clock: { offset_min: 0, from: null } } });
    const { picked } = parts(await html("1"));
    expect(picked).toContain("Days are UTC.</p>");
    expect(picked.split("UTC")).toHaveLength(2);
  });

  it("the words of new people, active people and paws, with a clock and without", async () => {
    const LEFT_OUT = "People who asked to be left out of come-back totals are not counted.";
    const words = async () => {
      const { picked } = parts(await html("1"));
      const active = card(picked, "Active people today");
      return [text(card(picked, "New people today")), text(active), active.match(/Source: <code>([^<]*)<\/code>/)?.[1], text(card(picked, "Paws earned, given and spent today"))];
    };
    const PAWS = "Given = paws from us: 3 for each new account&#x27;s first pet, and once 3 for each older account. Paws started on 23 Dec 2026.";
    expect(await words()).toEqual(["People who still have an account, by the day they joined.", `People who saved a new check-in that day. ${LEFT_OUT}`, "check_ins.created_at", PAWS]);
    ownerDay = false;
    expect(await words()).toEqual(["People who still have an account, by the day they joined (UTC).", `People with a check-in on that day (their own calendar day). ${LEFT_OUT}`, "check_ins.local_date", `${PAWS} Days are UTC.`]);
  });

  const NEW = (when: string) => [`Where new people are (${when})`, `Starter pet picks (${when})`, `Pets people got with paws (${when})`];
  // Some of the new numbers, the rest as they are.
  const numbers = (people: Partial<Dashboard["people"]>, got: Dashboard["pets"]["got"] = []) => (d: Dashboard): Dashboard => ({ ...d, people: { ...d.people, ...people }, pets: { ...d.pets, got } });
  // The answer's list of all accounts with only these rows in it, and the one for the countries under the floor.
  const naming = (rows: string[], floor = 5) => (d: Dashboard): Dashboard => ({ ...d, countries: { countries: [...rows.map((country) => ({ country, n: 900 })), { country: "other", n: 4 }], floor } });
  const SMALL = " Countries with fewer than 5 accounts in all share one row, as our privacy text says.";
  // A card's table, its rows as "name: number" too.
  const table = (part: string) => [...part.matchAll(/<tr><td>([^<]*)<\/td><td[^>]*>([^<]*)<\/td><\/tr>/g)].map((m) => `${m[1]}: ${m[2]}`);

  it("the free trials, and what people got: starter picks and pets with paws each in their own card, the most first", async () => {
    change = numbers({ trials_started: 1234 }, [{ pet: "bo", how: "starter", n: 4 }, { pet: "mangotree", how: "paws", n: 5 }, { pet: "moon", how: "paws", n: 12 }, { pet: "moon", how: "starter", n: 9 }]);
    const { picked } = parts(await html("1"));
    expect(tiles(picked)[3]).toEqual(["Free trials started", "1,234", "each person&#x27;s first"]);
    const [, picks = "", bought = ""] = NEW("today").map((title) => card(picked, title));
    expect(text(picks)).toBe("The first pet new people chose with their 3 starting paws.");
    expect(tips(picks)).toEqual(["Tsuki: 9", "Bo: 4"]);
    expect(text(bought)).toBe("Starter picks have their own card.");
    expect(tips(bought)).toEqual(["Tsuki: 12", "Juni: 5"]);
  });

  describe("where new people are", () => {
    const CODES = ["BR", "US", "ID", "VN", "DE", "IN", "MX", "FR", "ES", "JP", "GB", "PH", "IT", "PL", "KE", "CA", "NL"];
    const ROWS = ["Brazil: 100", "United States: 95", "Indonesia: 90", "Vietnam: 85", "Germany: 80", "India: 75", "Mexico: 70", "France: 65", "Spain: 60", "Japan: 55", "United Kingdom: 50", "Philippines: 45", "Italy: 40", "Poland: 35", "Kenya: 30", "Canada: 25", "Netherlands: 20"];
    // The first `count` of them, the biggest with 100 people and each next one with 5 fewer.
    const countries = (count: number) => CODES.slice(0, count).map((country, i) => ({ country, n: 100 - 5 * i }));
    const drawn = async (new_countries: { country: string; n: number }[], named = [...CODES, "not set"]) => {
      change = (d) => naming(named)(numbers({ new_countries })(d));
      return card(parts(await html("7")).picked, "Where new people are (last 7 days)");
    };

    it("seventeen countries: each one with its number, the biggest first, in the chart and in the table", async () => {
      const part = await drawn(countries(17).reverse());
      expect(text(part)).toBe("New people by the country in their account.");
      expect(tips(part)).toEqual(ROWS);
      expect(table(part)).toEqual(ROWS);
    });

    it("two hundred: none of them is left out or added up", async () => {
      const lands = Array.from({ length: 200 }, (_, i) => ({ country: `Land ${1000 + i}`, n: 200 - i }));
      expect(tips(await drawn(lands, lands.map((c) => c.country)))).toEqual(lands.map((c) => `${c.country}: ${c.n}`));
    });

    it("as many people in two countries: by name", async () => {
      expect(tips(await drawn(["VN", "BR", "US", "DE"].map((country) => ({ country, n: country === "US" ? 9 : 4 }))))).toEqual(["United States: 9", "Brazil: 4", "Germany: 4", "Vietnam: 4"]);
    });

    it("the people whose country isn't known are after all countries, in the list of all accounts or not", async () => {
      expect(tips(await drawn([{ country: "not set", n: 300 }, ...countries(17)]))).toEqual([...ROWS, "Unknown: 300"]);
      expect(tips(await drawn([...countries(2), { country: "not set", n: 1 }], CODES))).toEqual([...ROWS.slice(0, 2), "Unknown: 1"]);
    });

    it("a code that isn't one is shown as it is, and the page still draws", async () => {
      // 419 is one: a phone set to the Spanish of Latin America can have it.
      expect(tips(await drawn([{ country: "BR", n: 3 }, { country: "419", n: 2 }, { country: "Zz9", n: 1 }], ["BR", "419", "Zz9"]))).toEqual(["Brazil: 3", "Latin America: 2", "Zz9: 1"]);
    });

    it("few accounts in all: one row named after that on both cards, and nowhere on the page by name or code, whatever its number", async () => {
      // Brazil and Vietnam have enough accounts; the United States (95) and Indonesia (90) don't.
      const people = [...countries(4), { country: "not set", n: 7 }];
      change = (d) => naming(["BR", "VN"], 8)({ ...d, people: { ...d.people, new_countries: people }, activity: { ...d.activity, active_countries: people } });
      for (const [days, when] of [["1", "today"], ["7", "last 7 days"]] as const) {
        const out = await html(days);
        for (const title of [`Where new people are (${when})`, `Where active people are (${when})`]) {
          const part = card(out, title);
          expect(tips(part), title).toEqual(["Brazil: 100", "Vietnam: 85", "Countries with fewer than 8 accounts: 185", "Unknown: 7"]);
          expect(table(part), title).toEqual(tips(part));
          expect(text(part)?.endsWith(" Countries with fewer than 8 accounts in all share one row, as our privacy text says."), title).toBe(true);
        }
        expect(out, days).toContain("Vietnam");
        expect(out, days).not.toMatch(/United States|Indonesia|\b(?:US|ID)\b/);
      }
    });

    it("once the list of all accounts names every country, all three cards do, with no such row and no word about it", async () => {
      const people = [...countries(17), { country: "not set", n: 7 }];
      change = (d) => ({ ...d, people: { ...d.people, new_countries: people }, activity: { ...d.activity, active_countries: people }, countries: { countries: people, floor: 1 } });
      const out = await html("7");
      for (const title of ["Where new people are (last 7 days)", "Where active people are (last 7 days)", "Where people are, all accounts"]) expect(tips(card(out, title)), title).toEqual([...ROWS, "Unknown: 7"]);
      expect(out).not.toContain("Countries with fewer than");
    });
  });

  it("where people are, all accounts: every country in the answer, then the ones with few accounts, then the unknown ones", async () => {
    change = (d) => ({ ...d, countries: { countries: [{ country: "not set", n: 120 }, { country: "BR", n: 40 }, { country: "SE", n: 9 }, { country: "PH", n: 9 }, { country: "other", n: 18 }], floor: 5 } });
    const part = card(parts(await html("1")).now, "Where people are, all accounts");
    expect(tips(part)).toEqual(["Brazil: 40", "Philippines: 9", "Sweden: 9", "Countries with fewer than 5 accounts: 18", "Unknown: 120"]);
    expect(table(part)).toEqual(tips(part));
    expect(text(part)).toBe(`From the country in each account (the phone&#x27;s region when it was made, or what the person set in Me).${SMALL}`);
  });

  it("every pet has its row on each card of pets, the biggest first, and those with the same number by name", async () => {
    const pets = Object.keys(PET_NAMES), names = Object.values(PET_NAMES);
    expect(pets.length).toBeGreaterThan(20);
    // The first one has the most, and all the others have the same number.
    const most = (i: number) => (i === 0 ? 20 : 5);
    const rows = [`${names[0]}: 20`, ...names.slice(1).sort((a, b) => a.localeCompare(b, "en")).map((name) => `${name}: 5`)];
    change = (d) => ({
      ...d,
      pets: {
        owned: pets.map((pet, i) => ({ pet, how: "starter", n: most(i) })),
        got: (["starter", "paws"] as const).flatMap((how) => pets.map((pet, i) => ({ pet, how, n: most(i) }))),
        in_use: pets.map((pet, i) => ({ pet, n: most(i) })),
        per_pet: pets.map((pet, i) => ({ pet, wanted: most(i), plus_started: most(i), looked_at: 0, chose: 0, hidden: 0, shown: 0 })),
      },
    });
    const out = await html("1");
    for (const title of ["Starter pet picks (today)", "Pets people got with paws (today)", "Pets in use (today)", "Pets people want (today)", "Plus started from a pet (today)", "Pets owned, all so far", "Starter pet picks, all so far"]) {
      expect(tips(card(out, title)), title).toEqual(rows);
      expect(table(card(out, title)), title).toEqual(rows);
    }
  });

  it("no row of pets or countries is an other one, for every range, before the clock and with it", async () => {
    for (const clock of [false, true]) for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
      ownerDay = clock;
      const rows = tips(await html(days));
      expect(rows.length, days).toBeGreaterThan(50);
      expect(rows.filter((row) => /^other/i.test(row ?? "")), days).toEqual([]);
    }
  });

  it.each([
    ["1", "today", "Nothing so far today."],
    ["yesterday", "yesterday", "Nothing yesterday."],
    ["7", "last 7 days", "Nothing in the last 7 days."],
  ])("days=%s: nobody new, no pet and no trial: the three cards say so, and the tile is a real 0", async (days, when, nothing) => {
    change = numbers({ new_countries: [], trials_started: 0 });
    const { picked } = parts(await html(days));
    for (const title of NEW(when)) {
      expect(card(picked, title), title).toContain(`>${nothing}</p>`);
      expect(charts(card(picked, title)), title).toHaveLength(0);
    }
    expect(tiles(picked)[3]).toEqual(["Free trials started", "0", "each person&#x27;s first"]);
  });

  // The five cards of the four keys that came after the clock, as they're called for one day and for more.
  const LATER = (when: string) => [`Where active people are (${when})`, `Pets in use${when.startsWith("last") ? " per day" : ""} (${when})`, `Paws active people hold (${when})`, `Free trials started (${when}), by plan`, `Free trials started (${when}), by store`];

  it("with a platform picked, the new cards say they show all of them", async () => {
    // One country more than the list of all accounts names.
    const people = [{ country: "BR", n: 3 }, { country: "KE", n: 1 }];
    change = (d) => ({ ...d, people: { ...d.people, new_countries: people }, activity: { ...d.activity, active_countries: people } });
    const { picked } = parts(await html("1", "ios"));
    for (const title of [...NEW("today"), ...LATER("today")]) {
      const end = title.startsWith("Where ") ? SMALL : "";
      expect(text(card(picked, title))?.endsWith(` Shows all platforms: this card ignores the platform filter.${end}`), title).toBe(true);
    }
  });

  it("each new number is among the days picked only, and no total is there, for every range", async () => {
    // Each new number is 88,0.. and each total 99,0..
    let a = 0, b = 0;
    change = (d) => ({
      ...d,
      people: { ...d.people, accounts: { guest: ++b, email: ++b }, new_countries: [{ country: "BR", n: ++a }, { country: "not set", n: ++a }], trials_started: ++a, trials: { by_plan: { yearly: ++a, monthly: ++a, other: ++a }, by_store: { play: ++a, apple: ++a, stripe: ++a } } },
      activity: { ...d.activity, active_countries: [{ country: "BR", n: ++a }, { country: "not set", n: ++a }] },
      plus: { plus_now: ++b, trialing: ++b, pending_cancel: ++b, by_plan: { yearly: ++b, monthly: ++b, other: ++b }, by_store: { play: ++b, apple: ++b, stripe: ++b }, in_store_grace: ++b, web_past_due: ++b },
      // As many a day as the others: more days show the average.
      pets: { ...d.pets, owned: d.pets.owned.map((x) => ({ ...x, n: ++b })), got: [{ pet: "bo", how: "starter", n: ++a }, { pet: "moon", how: "paws", n: ++a }], in_use: [{ pet: "bo", n: ++a * d.activity.active_per_day.length }] },
      // Few paws a day, or 90 days of them could be 99,0.. too.
      paws: { per_day: d.paws.per_day.map((x) => ({ ...x, earned: 3, spent: 2, gifted: 1 })), balances: { "0": ++b, "1-3": ++b, "4-6": ++b, "7-10": ++b, "11-13": ++b, "14+": ++b }, held: { "0": ++a, "1-3": ++a, "4-6": ++a, "7-10": ++a, "11-13": ++a, "14+": ++a } },
      countries: { ...d.countries, countries: d.countries.countries.map((x) => ({ ...x, n: ++b })) },
    });
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
      a = 88_000;
      b = 99_000;
      const { picked, now } = parts(await html(days));
      expect(a, days).toBe(88_020);
      for (let n = 88_001; n <= 88_020; n++) expect(picked, `${days} ${n}`).toContain(n.toLocaleString("en-US"));
      expect(picked, days).not.toContain("99,0");
      expect(now, days).toContain("99,0");
      expect(now, days).not.toContain("88,0");
    }
  });

  describe("new people who came back", () => {
    // A row of the answer: who joined, then how many of them were old enough for day 1, 3 and 7, and how many came back.
    type Pair = [old: number, back: number];
    const day = (d: string, new_users: number, one: Pair, three: Pair, seven: Pair): ComeBack => ({
      day: `2026-12-${d}`, new_users, old_enough_1d: one[0], came_back_1d: one[1], old_enough_3d: three[0], came_back_3d: three[1], old_enough_7d: seven[0], came_back_7d: seven[1],
    });
    const answer = (came_back: ComeBack[]) => (d: Dashboard): Dashboard => ({ ...d, activity: { ...d.activity, came_back } });
    const lines = (part: string) => [...part.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<t[hd][^>]*>([^<]*)</g)].map((c) => c[1]).join(" | "));
    const HEAD = "Day | New | 1 day later | 3 days later | 7 days later";
    const back = async (days: string, platform?: string) => card(parts(await html(days, platform)).picked, BACK);

    it("a row a day, the newest first: how many and what part, too early until all of a day's people are old enough, too few under five, and the average of the days with numbers", async () => {
      change = answer([
        day("19", 10, [10, 3], [10, 2], [0, 0]),
        day("20", 0, [0, 0], [0, 0], [0, 0]),
        day("21", 300, [300, 1], [300, 0], [0, 0]),
        day("22", 5, [5, 5], [4, 2], [0, 0]),
        day("23", 6, [6, 1], [0, 0], [0, 0]),
        day("24", 5, [2, 1], [0, 0], [0, 0]),
        day("25", 2, [0, 0], [0, 0], [0, 0]),
      ]);
      expect(lines(await back("7"))).toEqual([
        HEAD,
        "12-25 | 2 | too early | too early | too early",
        "12-24 | 5 | too early | too early | too early",
        "12-23 | 6 | 1 (17%) | too early | too early",
        "12-22 | 5 | 5 (100%) | too early | too early",
        "12-21 | 300 | 1 (&lt;1%) | 0 (0%) | too early",
        "12-20 | 0 | – | – | –",
        "12-19 | 10 | 3 (30%) | 2 (20%) | too early",
        // 10 of 321, and 2 of 310: everyone who joined on those days together, not the days' own parts, and no day that's too early.
        "Average of the days shown | 3% | 1% | too early",
      ]);
    });

    it("four new people and five side by side: the four are only counted as new, and nothing of them is in the average", async () => {
      change = answer([day("23", 5, [5, 1], [0, 0], [0, 0]), day("24", 4, [4, 4], [0, 0], [0, 0]), day("25", 4, [0, 0], [0, 0], [0, 0])]);
      const out = await back("3");
      expect(lines(out)).toEqual([
        HEAD,
        // Too early comes first: it can still be five by the end of today.
        "12-25 | 4 | too early | too early | too early",
        "12-24 | 4 | too few | too early | too early",
        "12-23 | 5 | 1 (20%) | too early | too early",
        "Average of the days shown | 20% | too early | too early",
      ]);
    });

    it("only days with fewer than five: no percentage anywhere, and the last line says too few, or too early while one of them is", async () => {
      const small = (d: string, n: number, seven: Pair) => day(d, n, [n, n], [n, 1], seven);
      change = answer([small("14", 4, [4, 3]), small("15", 1, [1, 1]), day("16", 0, [0, 0], [0, 0], [0, 0]), small("17", 3, [0, 0])]);
      const out = await back("7");
      expect(lines(out)).toEqual([
        HEAD,
        "12-17 | 3 | too few | too few | too early",
        "12-16 | 0 | – | – | –",
        "12-15 | 1 | too few | too few | too few",
        "12-14 | 4 | too few | too few | too few",
        "Average of the days shown | too few | too few | too early",
      ]);
      expect(out).not.toContain("%");
    });

    it("one day is one row with no average, and today is always too early, never a 0", async () => {
      for (const days of ["1", "yesterday"]) {
        const out = await back(days);
        expect(lines(out), days).toHaveLength(2);
        expect(lines(out)[1], days).toMatch(/^12-2[45] \| \d+ \| too early \| too early \| too early$/);
        expect(text(out), days).not.toContain("average");
      }
    });

    it("every day of the range has its row, once: all in sight up to 30 days, of 90 the last 30, and the 60 before behind a closed line", async () => {
      for (const n of [3, 7, 30, 90]) {
        const out = await back(String(n));
        const [last = "", before = ""] = out.split("<details");
        const rows = (part: string) => lines(part).filter((l) => /^\d\d-\d\d \|/.test(l)).map((l) => l.slice(0, 5));
        const all = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 25 - i)).toISOString().slice(5, 10));
        expect(rows(last), String(n)).toEqual(all.slice(0, 30));
        expect(rows(before), String(n)).toEqual(all.slice(30));
        expect(lines(last).at(-1), String(n)).toMatch(/^Average of the days shown \| \d+% \| (\d+%|too early) \| (\d+%|too early)$/);
        expect(before.includes("><summary>The 60 days before</summary>"), String(n)).toBe(n === 90);
        expect(before, String(n)).not.toMatch(/^[^>]* open|Average/);
      }
    });

    it("the average is of the whole range, the days behind the line too", async () => {
      // 10 new people a day: of the last 30 days nobody came back, of the 60 before everybody.
      change = (d) => answer(d.activity.came_back!.map(({ day }, i): ComeBack => {
        const n = i < 60 ? 10 : 0;
        return { day, new_users: 10, old_enough_1d: 10, came_back_1d: n, old_enough_3d: 10, came_back_3d: n, old_enough_7d: 10, came_back_7d: n };
      }))(d);
      expect(lines((await back("90")).split("<details")[0]!).at(-1)).toBe("Average of the days shown | 67% | 67% | 67%");
    });

    it("until the database has it, the page is the same but for that card: no gap and no error, for every range", async () => {
      for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
        change = asIs;
        const whole = await html(days), section = `${card(whole, BACK)}</section>`;
        expect(section, days).toContain(BACK);
        change = (d) => ({ ...d, activity: { ...d.activity, came_back: undefined } });
        const without = await html(days);
        expect(without, days).toBe(whole.replace(section, ""));
        expect(without, days).not.toMatch(/came back<|role="alert"|undefined|NaN/);
      }
    });

    it("nobody new: the card says so, with no table", async () => {
      change = answer([day("25", 0, [0, 0], [0, 0], [0, 0])]);
      const out = await back("1");
      expect(out).toContain(">Nothing so far today.</p>");
      expect(out).not.toContain("<table");
    });

    it("the card says when its days end, whom it leaves out, what came back means, and that it shows all platforms when one is picked", async () => {
      const left = "People who asked to be left out are not counted, so &quot;New&quot; can be lower than on the first card. Days with fewer than 5 new people show no return numbers. &quot;Came back&quot; means they made or changed a check-in or an entry, or wrote to their pet, exactly 1, 3 or 7 days after the day they joined, by their own calendar. ";
      for (const days of ["1", "7"]) {
        const out = await html(days, "ios");
        expect(titles(parts(out).picked)[0], days).toMatch(/^New people (today|per day)$/);
        expect(text(card(out, BACK))?.startsWith(`Days end at your midnight. ${left}`), days).toBe(true);
        expect(text(card(out, BACK))?.endsWith(" Shows all platforms: this card ignores the platform filter."), days).toBe(true);
      }
      // A clock at UTC: the days end at that midnight, wherever the reader is.
      change = (d) => ({ ...d, people: { ...d.people, clock: { offset_min: 0, from: null } } });
      expect(text(await back("7"))?.startsWith(left)).toBe(true);
    });
  });

  describe("the five keys that came after the clock", () => {
    const STEP: Record<string, { without: (d: Dashboard) => Dashboard; cards: (when: string) => string[] }> = {
      trials: { without: (d) => ({ ...d, people: { ...d.people, trials: undefined } }), cards: (when) => LATER(when).slice(3) },
      active_countries: { without: (d) => ({ ...d, activity: { ...d.activity, active_countries: undefined } }), cards: (when) => LATER(when).slice(0, 1) },
      in_use: { without: (d) => ({ ...d, pets: { ...d.pets, in_use: undefined } }), cards: (when) => LATER(when).slice(1, 2) },
      held: { without: (d) => ({ ...d, paws: { ...d.paws, held: undefined } }), cards: (when) => LATER(when).slice(2, 3) },
      came_back: { without: (d) => ({ ...d, activity: { ...d.activity, came_back: undefined } }), cards: () => [BACK] },
    };

    it.each(Object.keys(STEP))("without %s its card isn't there, and every other one is", async (key) => {
      const { without, cards } = STEP[key]!;
      change = without;
      for (const [days, when] of [["1", "today"], ["7", "last 7 days"]] as const) {
        const all = days === "1" ? oneDay(when) : [...moreDays(7), WEEKLY];
        const { picked, now } = parts(await html(days));
        expect(titles(picked), days).toEqual(all.filter((title) => !cards(when).includes(title)));
        expect(tiles(picked)[3]?.[0], days).toBe("Free trials started");
        expect(titles(now), days).toEqual(NOW);
        expect(picked, days).not.toMatch(/undefined|NaN/);
      }
    });

    it("without all five, the page of the clock's own step: its cards, and no word about what's missing", async () => {
      change = (d) => Object.values(STEP).reduce((x, { without }) => without(x), d);
      const { picked } = parts(await html("1"));
      expect(titles(picked)).toEqual(oneDay("today").filter((title) => ![...LATER("today"), BACK].includes(title)));
      expect(charts(picked)).toHaveLength(10);
      expect(picked).not.toContain(">Nothing");
    });

    // The four of them, and a clock that began long ago: no note about earlier days.
    const allFour = (in_use: { pet: string; n: number }[]) => (d: Dashboard): Dashboard => ({
      ...d,
      people: { ...d.people, clock: { offset_min: 540, from: "2026-01-01" }, trials: { by_plan: { yearly: 3, monthly: 2, other: 1 }, by_store: { play: 4, apple: 2, stripe: 0 } } },
      activity: { ...d.activity, active_countries: [{ country: "not set", n: 30 }, { country: "BR", n: 9 }, { country: "US", n: 1002 }] },
      pets: { ...d.pets, in_use },
      paws: { ...d.paws, held: { "0": 7, "1-3": 6, "4-6": 5, "7-10": 4, "11-13": 3, "14+": 2 } },
    });

    it.each([
      ["1", "today", "The pet on screen in each active install. Installs, not people.", "People who saved a check-in, by the paws they have now.", ["Tsuki: 1,400", "Bo: 21"]],
      ["yesterday", "yesterday", "The pet on screen in each active install. Installs, not people.", "People who saved a check-in, by the paws they had at the end of it.", ["Tsuki: 1,400", "Bo: 21"]],
      ["7", "last 7 days", "The pet on screen in each active install, per day on average. Installs, not people.", "People who saved a check-in, by the paws they had at the end of it.", ["Tsuki: 200.0", "Bo: 3.0"]],
    ])("days=%s: the words and the rows of each of their cards", async (days, when, inUse, held, pets) => {
      change = allFour([{ pet: "bo", n: 21 }, { pet: "moon", n: 1400 }]);
      const { picked } = parts(await html(days));
      expect(LATER(when).map((title) => [text(card(picked, title)), tips(card(picked, title))])).toEqual([
        ["People who saved a check-in, by the country in their account.", ["United States: 1,002", "Brazil: 9", "Unknown: 30"]],
        [inUse, pets],
        [held, ["0 paws: 7", "1–3: 6", "4–6: 5", "7–10: 4", "11–13: 3", "14 or more: 2"]],
        ["Each person&#x27;s first free week, by the plan they are on now. Plus bought without a free week isn&#x27;t in it: we don&#x27;t store when it began.", ["Yearly: 3", "Monthly: 2", "Web (plan not known): 1"]],
        ["The same free weeks, by where they were started.", ["Google Play: 4", "App Store: 2", "Web: 0"]],
      ]);
      const source = (part: string) => part.match(/>Source: ([\s\S]*?)<\/div>/)?.[1]?.replace(/<\/?code>/g, "");
      expect(LATER(when).slice(0, 2).map((title) => source(card(picked, title)))).toEqual(["check_ins.created_at, profiles.country.", "pet_daily event active, per pet."]);
    });

    it("every country of active people, a small one in its own kind of row, and the unknown ones after them", async () => {
      const codes = ["BR", "US", "ID", "VN", "DE", "IN", "MX", "FR", "ES", "JP", "GB", "PH"];
      change = (d) => naming(codes)({ ...d, activity: { ...d.activity, active_countries: [{ country: "not set", n: 500 }, { country: "KE", n: 200 }, ...codes.map((country, i) => ({ country, n: 100 - i }))] } });
      const part = card(parts(await html("7")).picked, "Where active people are (last 7 days)"), rows = tips(part);
      expect(rows).toHaveLength(14);
      expect([rows[0], ...rows.slice(9)]).toEqual(["Brazil: 100", "Japan: 91", "United Kingdom: 90", "Philippines: 89", "Countries with fewer than 5 accounts: 200", "Unknown: 500"]);
      expect(text(part)?.endsWith(SMALL)).toBe(true);
    });

    it("more days of pets: each one's average a day, one decimal in the chart and the table", async () => {
      const SUMS: [string, number][] = [["bo", 70], ["moon", 63], ["kuma", 50], ["mochi", 40], ["fen", 30], ["chick", 21], ["hen", 15], ["sage", 8], ["pip", 3]];
      change = allFour(SUMS.map(([pet, n]) => ({ pet, n })));
      const part = card(parts(await html("7")).picked, "Pets in use per day (last 7 days)");
      expect(tips(part)).toEqual(["Bo: 10.0", "Tsuki: 9.0", "Kuma: 7.1", "Mochi: 5.7", "Fen: 4.3", "Kiki: 3.0", "Rosie: 2.1", "Sage: 1.1", "Pip: 0.4"]);
      expect(table(part)).toEqual(tips(part));
      expect(part).toContain("<th>Pet</th><th>Installs per day</th>");
      // The bars go by the sums: the first is as wide as they get, and the second 9/10 of it.
      expect([...part.matchAll(/<i style="width:calc\(\(100% - 60px\) \* ([\d.]+)\)/g)].slice(0, 2).map((m) => Number(m[1]))).toEqual([1, 0.9]);
    });

    it("a pet on hardly any screen says so: less than 0.1 a day isn't 0.0", async () => {
      change = allFour([{ pet: "bo", n: 45 }, { pet: "moon", n: 2 }, { pet: "kuma", n: 1 }]);
      expect(tips(card(parts(await html("30")).picked, "Pets in use per day (last 30 days)"))).toEqual(["Bo: 1.5", "Tsuki: 0.1", "Kuma: &lt;0.1"]);
    });

    it.each([
      ["1", "today", "Nothing so far today."],
      ["yesterday", "yesterday", "Nothing yesterday."],
      ["7", "last 7 days", "Nothing in the last 7 days."],
    ])("days=%s: nobody active and no trial: their cards say so, with no chart or table", async (days, when, nothing) => {
      change = (d) => ({
        ...d,
        people: { ...d.people, trials: { by_plan: { yearly: 0, monthly: 0, other: 0 }, by_store: { play: 0, apple: 0, stripe: 0 } } },
        activity: { ...d.activity, active_countries: [] },
        pets: { ...d.pets, in_use: [] },
        paws: { ...d.paws, held: { "0": 0, "1-3": 0, "4-6": 0, "7-10": 0, "11-13": 0, "14+": 0 } },
      });
      const { picked } = parts(await html(days));
      for (const title of LATER(when)) {
        expect(card(picked, title), title).toContain(`>${nothing}</p>`);
        expect(charts(card(picked, title)), title).toHaveLength(0);
        expect(card(picked, title), title).not.toContain("<details");
      }
    });
  });

  describe("paws earned, given and spent", () => {
    const paws = (earned: number, gifted: number, spent: number) => (d: Dashboard): Dashboard => ({ ...d, paws: { ...d.paws, per_day: d.paws.per_day.map((x) => ({ ...x, earned, gifted, spent })) } });

    it("one day: a bar each, in its own colour", async () => {
      change = paws(30, 3, 9);
      const part = card(await html("1"), "Paws earned, given and spent today");
      expect(tips(part)).toEqual(["Earned: 30", "Given: 3", "Spent: 9"]);
      expect([...part.matchAll(/<i style="width:[^"]*background:var\((--s[0-9])\)"/g)].map((m) => m[1])).toEqual(["--s1", "--s3", "--s2"]);
      expect(part).toContain("<th>Day</th><th>Earned</th><th>Given</th><th>Spent</th>");
    });

    it("more days: a line each, in the same colours, which the legend names", async () => {
      change = paws(30, 3, 9);
      const part = card(await html("3"), "Paws earned, given and spent per day");
      expect(tips(part)).toEqual(["12-23", "12-24", "12-25"].map((day) => `${day}: Earned 30 · Given 3 · Spent 9`));
      expect([...part.matchAll(/stroke="var\((--s[0-9])\)"/g)].map((m) => m[1])).toEqual(["--s1", "--s3", "--s2"]);
      expect([...part.matchAll(/<i style="background:var\((--s[0-9])\)"><\/i>([^<]*)</g)].map((m) => m.slice(1))).toEqual([["--s1", "Earned"], ["--s3", "Given"], ["--s2", "Spent"]]);
      expect([...part.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].slice(0, 4).map((m) => m[1])).toEqual(["2026-12-23", "30", "3", "9"]);
    });

    it("only given ones: that's something, so the card isn't empty", async () => {
      change = paws(0, 3, 0);
      const part = card(await html("1"), "Paws earned, given and spent today");
      expect(part).not.toContain("Nothing so far today.");
      expect(tips(part)).toEqual(["Earned: 0", "Given: 3", "Spent: 0"]);
    });

    const packs = (rows: { day: string; bought: number; refunded: number }[]) => (d: Dashboard): Dashboard => {
      const p = paws(30, 3, 9)(d);
      return { ...p, paws: { ...p.paws, packs: rows } };
    };

    it("bought paws: a line of their own, 0 on days without any, and what refunds took back in the table", async () => {
      change = packs([{ day: "2026-12-24", bought: 60, refunded: 10 }]);
      const part = card(await html("3"), "Paws earned, given, bought and spent per day");
      expect(tips(part)).toEqual([["12-23", 0], ["12-24", 60], ["12-25", 0]].map(([day, n]) => `${day}: Earned 30 · Given 3 · Bought ${n} · Spent 9`));
      expect([...part.matchAll(/stroke="var\((--s[0-9])\)"/g)].map((m) => m[1])).toEqual(["--s1", "--s3", "--s4", "--s2"]);
      expect(part).toContain("<th>Day</th><th>Earned</th><th>Given</th><th>Bought</th><th>Spent</th><th>Taken back</th>");
      expect([...part.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].slice(6, 12).map((m) => m[1])).toEqual(["2026-12-24", "30", "3", "60", "9", "10"]);
    });

    it("no pack sold yet: the card as it was", async () => {
      change = packs([]);
      const part = card(await html("1"), "Paws earned, given and spent today");
      expect(tips(part)).toEqual(["Earned: 30", "Given: 3", "Spent: 9"]);
      expect(part).not.toContain("Bought");
    });
  });

  describe("the five cards of the app's own counters", () => {
    const FIVE = (when: string) => [`Pets people want (${when})`, `Plus started from a pet (${when})`, `First-run steps (${when})`, `App versions in use (${when})`, ...LATER(when).slice(1, 2)];
    const clock = (from: Clock["from"], offset_min = 540) => (d: Dashboard): Dashboard => ({ ...d, people: { ...d.people, clock: { offset_min, from } } });
    const count = (out: string) => out.split("Follows your midnight").length - 1;

    // Today is 25 December by the clock too, so the last 7 days begin on the 19th.
    it.each([
      ["7", "last 7 days", "2026-12-20", "20 Dec"],
      ["30", "last 30 days", "2026-12-20", "20 Dec"],
      ["yesterday", "yesterday", "2026-12-25", "25 Dec"],
      ["1", "today", "2026-12-26", "26 Dec"],
    ])("days=%s (%s), with a day before the clock's first one, %s: their text ends with a note, and no other does", async (days, when, from, date) => {
      change = clock(from);
      const out = await html(days);
      const note = ` Follows your midnight from ${date} on. Earlier days ran from 09:00 to 09:00.`;
      for (const title of FIVE(when)) expect(text(card(out, title))?.endsWith(note), title).toBe(true);
      expect(count(out)).toBe(5);
    });

    it("no note from the clock's first day on, nor for UTC days, nor for a first day that is no date", async () => {
      for (const [days, from] of [["7", "2026-12-19"], ["7", "2026-12-10"], ["1", "2026-12-25"], ["yesterday", "2026-12-24"]] as const) {
        change = clock(from);
        const out = await html(days);
        expect(titles(out), `${days} ${from}`).toContain("Plus right now, by plan");
        expect(count(out), `${days} ${from}`).toBe(0);
      }
      for (const none of [clock(null), clock("2099-99-99"), clock("2026-12-20", 0), clock("2026-12-20", 9999)]) {
        change = none;
        const out = await html("7");
        expect(titles(out)).toContain("Plus right now, by plan");
        expect(count(out)).toBe(0);
      }
    });

    it("the note is after what they say of the platform", async () => {
      change = clock("2026-12-20");
      const out = await html("7", "ios");
      const [want, , steps, , inUse] = FIVE("last 7 days").map((title) => text(card(out, title)));
      for (const all of [want, inUse]) expect(all).toContain(" Shows all platforms: this card ignores the platform filter. Follows your midnight from 20 Dec on.");
      expect(steps).toContain(" iPhone only. Follows your midnight from 20 Dec on.");
    });
  });
});

describe("the app versions", () => {
  const on = (...versions: [string, number][]) => (d: Dashboard): Dashboard => ({ ...d, installs: { ...d.installs, versions: versions.map(([version, n]) => ({ platform: "android" as const, version, n })) } });
  const names = (part: string) => [...part.matchAll(/background:var\((--s\d)\)"><\/i>([^<]+)<\/span>/g)].map((m) => `${m[2]} ${m[1]}`);

  it("the three newest have a colour of their own, a new one from its first install on, and the others are Older", async () => {
    change = on(["2.2.4", 4000], ["2.2.3", 300], ["2.1.9", 2000], ["2.0.1", 1500], ["1.4.6", 900], ["9.0.0", 1]);
    const part = card(parts(await html("1")).picked, "App versions in use (today)");
    expect(names(part)).toEqual(["9.0 --s1", "2.2 --s2", "2.1 --s3", "Older --s4"]);
    const row = part.match(/<tr><td>Android<\/td>[\s\S]*?<\/tr>/)?.[0] ?? "";
    expect([...row.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1])).toEqual(["Android", "1", "4,300", "2,000", "2,400"]);
  });

  it("2.10 is newer than 2.9", async () => {
    change = on(["2.9.0", 10], ["2.10.0", 5], ["2.8.0", 3]);
    expect(names(card(parts(await html("1")).picked, "App versions in use (today)"))).toEqual(["2.10 --s1", "2.9 --s2", "2.8 --s3", "Older --s4"]);
  });
});

describe("the charts on a phone", () => {
  it("no text is part of a drawing, which shrinks with its card, and no size in the stylesheet is under 11px", async () => {
    for (const clock of [false, true]) for (const days of ["1", "3", "30", "90"]) {
      ownerDay = clock;
      const out = await html(days);
      expect(charts(out).length, days).toBeGreaterThan(12);
      expect(out, days).not.toContain("<text");
    }
    remembered.offset = 0;
    const sizes = [...readFileSync("src/app/admin/moodbow/dashboard/dashboard.module.css", "utf8").matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBe(11);
  });

  it("a column's parts and its hover text hold the day's numbers", async () => {
    const [first] = charts(await html("3"));
    // Three days, each with guests and people with email: six parts, none taller than the plot.
    const heights = [...first!.matchAll(/<i style="height:([\d.]+)%;background:var\(--s[12]\)"/g)].map((m) => Number(m[1]));
    expect(heights).toHaveLength(6);
    for (const h of heights) expect(h).toBeLessThanOrEqual(100);
    expect(first).toMatch(/data-tip="12-25: Guest \d+ · Email \d+ · total \d+"/);
  });
});

describe("the dashboard's words", () => {
  it("one late payment is singular, and the starter picks say until when Bo was selected", async () => {
    const out = await html();
    expect(out).toContain("9 renewals are due to stop.");
    expect(out).toContain("3 are in the store&#x27;s grace period; 1 web payment is late but still inside its 7 days.");
    expect(out).toContain("The first pet new people chose with their 3 starting paws. Until app 2.2.4 Bo was selected for them. Only 3-paw pets can be picked.");
  });

  it("the first run says when people choose their pet, in the newest versions and in older ones", async () => {
    expect(await html()).toContain("skipped). In the newest app versions people choose their pet first, before the check-in; in older ones, after the account (see Starter pet picks). Installs, not people.");
  });
});
