// The page as the server sends it, with the made-up numbers: the days picked, then right now, and no total from one part
// in the other. One day has no empty chart, and nothing says "1 days".
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { remembered } from "@/lib/admin/dashboard/client";
import type { Clock, DashRequest, Dashboard } from "@/lib/admin/dashboard/contract";
import { dashboardFixture } from "@/lib/admin/dashboard/fixtures";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));
// The made-up numbers, unless a test changes some of them.
const asIs = (d: Dashboard) => d;
let change = asIs;
// false: the answer as it is before the database step, without the clock and the keys that came with it.
let ownerDay = false;
vi.mock("@/lib/admin/dashboard/fixtures", async (original) => {
  const { dashboardFixture } = await original<typeof import("@/lib/admin/dashboard/fixtures")>();
  return { dashboardFixture: (req: Parameters<typeof dashboardFixture>[0]) => change(dashboardFixture(req, ownerDay)) };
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

const html = async (days?: string, platform?: string) => renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({ days, platform }) }));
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

// Everything above is the page before the database step. This is the page after it: the answer has a clock (UTC+9 in the
// made-up one) and the numbers that came with it.
describe("with the owner's day", () => {
  beforeEach(() => {
    ownerDay = true;
  });
  // The page's server remembers the clock: each test starts as a new server.
  afterEach(() => {
    vi.unstubAllGlobals();
    remembered.offset = 0;
  });

  const oneDay = (day: string) => [`New people ${day}`, `Where new people are (${day})`, `Active people ${day}`, `Starter pet picks (${day})`, `Pets people got with paws (${day})`, `Paws earned and spent ${day}`, `Pets people want (${day})`, `Plus started from a pet (${day})`, `First-run steps (${day})`, `App versions in use (${day})`];
  const moreDays = (n: number) => ["New people per day", `Where new people are (last ${n} days)`, "Active people per day", `Starter pet picks (last ${n} days)`, `Pets people got with paws (last ${n} days)`, "Paws earned and spent per day", `Pets people want (last ${n} days)`, `Plus started from a pet (last ${n} days)`, `First-run steps (last ${n} days)`, `App versions in use (last ${n} days)`];

  it.each([
    ["1", "Active people", oneDay("today")],
    ["yesterday", "Active people", oneDay("yesterday")],
    ["3", "Active people per day", moreDays(3)],
    ["7", "Active people per day", [...moreDays(7), WEEKLY]],
    ["30", "Active people per day", [...moreDays(30), WEEKLY]],
    ["90", "Active people per day", [...moreDays(90), WEEKLY]],
  ])("days=%s: three cards and a tile more, in their places, and right now as it was", async (days, people, cards) => {
    const { picked, now } = parts(await html(days));
    expect(titles(picked)).toEqual(cards);
    expect(tiles(picked).map((t) => t[0])).toEqual(["New people", people, "Paws earned", "Free trials started"]);
    expect(titles(now)).toEqual(NOW);
    expect(tiles(now).map((t) => t[0])).toEqual(["People with an account", "Plus", ...(days === "yesterday" ? [] : ["Active this week"])]);
    for (const c of charts(picked)) expect(c).toMatch(/<path d="M[^"]*[VHLvh]/);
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
      return [text(card(picked, "New people today")), text(active), active.match(/Source: <code>([^<]*)<\/code>/)?.[1], text(card(picked, "Paws earned and spent today"))];
    };
    expect(await words()).toEqual(["People who still have an account, by the day they joined.", `People who saved a new check-in that day. ${LEFT_OUT}`, "check_ins.created_at", "Paws started on 23 Dec 2026."]);
    ownerDay = false;
    expect(await words()).toEqual(["People who still have an account, by the day they joined (UTC).", `People with a check-in on that day (their own calendar day). ${LEFT_OUT}`, "check_ins.local_date", "Paws started on 23 Dec 2026. Days are UTC."]);
  });

  const NEW = (when: string) => [`Where new people are (${when})`, `Starter pet picks (${when})`, `Pets people got with paws (${when})`];
  // Some of the new numbers, the rest as they are.
  const numbers = (people: Partial<Dashboard["people"]>, got: Dashboard["pets"]["got"] = []) => (d: Dashboard): Dashboard => ({ ...d, people: { ...d.people, ...people }, pets: { ...d.pets, got } });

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
    const TEN = ["Brazil: 100", "United States: 95", "Indonesia: 90", "Vietnam: 85", "Germany: 80", "India: 75", "Mexico: 70", "France: 65", "Spain: 60", "Japan: 55"];
    // The first `count` of them, the biggest with 100 people and each next one with 5 fewer.
    const countries = (count: number) => CODES.slice(0, count).map((country, i) => ({ country, n: 100 - 5 * i }));
    const drawn = async (new_countries: { country: string; n: number }[]) => {
      change = numbers({ new_countries });
      return card(parts(await html("7")).picked, "Where new people are (last 7 days)");
    };

    it("seventeen countries: the ten biggest, and the other 7 together", async () => {
      const part = await drawn(countries(17));
      expect(text(part)).toBe("New people by the country in their account.");
      expect(tips(part)).toEqual([...TEN, "Other 7 countries: 245"]);
    });

    it("eleven: all of them, as one other would take the same room", async () => {
      expect(tips(await drawn(countries(11)))).toEqual([...TEN, "United Kingdom: 50"]);
    });

    it("not set is no country: it's after them, and not one of the ten or the others", async () => {
      expect(tips(await drawn([{ country: "not set", n: 300 }, ...countries(17)]))).toEqual([...TEN, "Other 7 countries: 245", "Not set: 300"]);
      expect(tips(await drawn([...countries(2), { country: "not set", n: 1 }]))).toEqual([...TEN.slice(0, 2), "Not set: 1"]);
    });

    it("a code that isn't one is shown as it is, and the page still draws", async () => {
      // 419 is one: a phone set to the Spanish of Latin America can have it.
      expect(tips(await drawn([{ country: "BR", n: 3 }, { country: "419", n: 2 }, { country: "Zz9", n: 1 }]))).toEqual(["Brazil: 3", "Latin America: 2", "Zz9: 1"]);
    });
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

  it("with a platform picked, the three cards say they show all of them", async () => {
    const { picked } = parts(await html("1", "ios"));
    for (const title of NEW("today")) expect(text(card(picked, title)), title).toMatch(/ Shows all platforms: this card ignores the platform filter\.$/);
  });

  it("each new number is among the days picked only, and no total is there", async () => {
    // Each new number is 88,0.. and each total 99,0..
    let a = 0, b = 0;
    change = (d) => ({
      ...d,
      people: { ...d.people, accounts: { guest: ++b, email: ++b }, new_countries: [{ country: "BR", n: ++a }, { country: "not set", n: ++a }], trials_started: ++a },
      plus: { plus_now: ++b, trialing: ++b, pending_cancel: ++b, by_plan: { yearly: ++b, monthly: ++b, other: ++b }, by_store: { play: ++b, apple: ++b, stripe: ++b }, in_store_grace: ++b, web_past_due: ++b },
      pets: { ...d.pets, owned: d.pets.owned.map((x) => ({ ...x, n: ++b })), got: [{ pet: "bo", how: "starter", n: ++a }, { pet: "moon", how: "paws", n: ++a }] },
      paws: { ...d.paws, balances: { "0": ++b, "1-3": ++b, "4-6": ++b, "7-10": ++b, "11-13": ++b, "14+": ++b } },
      countries: { ...d.countries, countries: d.countries.countries.map((x) => ({ ...x, n: ++b })) },
    });
    for (const days of ["1", "yesterday", "3", "7", "30"]) {
      a = 88_000;
      b = 99_000;
      const { picked, now } = parts(await html(days));
      for (const n of ["88,001", "88,002", "88,003", "88,004", "88,005"]) expect(picked, days).toContain(n);
      expect(picked, days).not.toContain("99,0");
      expect(now, days).toContain("99,0");
      expect(now, days).not.toContain("88,0");
    }
  });

  describe("the four cards of the app's own counters", () => {
    const FOUR = (when: string) => [`Pets people want (${when})`, `Plus started from a pet (${when})`, `First-run steps (${when})`, `App versions in use (${when})`];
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
      for (const title of FOUR(when)) expect(text(card(out, title))?.endsWith(note), title).toBe(true);
      expect(count(out)).toBe(4);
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
      const [want, , steps] = FOUR("last 7 days").map((title) => text(card(out, title)));
      expect(want).toContain(" Shows all platforms: this card ignores the platform filter. Follows your midnight from 20 Dec on.");
      expect(steps).toContain(" iPhone only. Follows your midnight from 20 Dec on.");
    });
  });
});
