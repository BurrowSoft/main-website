// The dashboard client, server to server, against a fake function; plus the contract check and the fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadDashboard, loadRange, remembered } from "./client";
import { BACK_AFTER, type DashRequest, dashRequest, isDashboard, offsetOf, platformOf, rangeOf } from "./contract";
import { dashboardFixture } from "./fixtures";

const KEY = "k".repeat(40);
const ENV = { ADMIN_SUGGESTIONS_URL_MOODBOW: "https://example-ref.supabase.co", ADMIN_SUGGESTIONS_KEY_MOODBOW: KEY, VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv;
const REQ: DashRequest = { from: "2026-12-01", to: "2026-12-07" };

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("the dashboard client", () => {
  it("POSTs the request to moodbow's admin-dashboard with the same key, and nothing a browser would send", async () => {
    const { impl, calls } = fakeFetch(200, dashboardFixture(REQ));
    const res = await loadDashboard({ ...REQ, platform: "ios" }, { env: ENV, fetchImpl: impl });
    expect(res).toMatchObject({ ok: true, fixtures: false });
    const { url, init } = calls[0]!;
    expect(url).toBe("https://example-ref.supabase.co/functions/v1/admin-dashboard");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
    expect(JSON.parse(String(init.body))).toEqual({ from: "2026-12-01", to: "2026-12-07", platform: "ios" });
    const headers = new Headers(init.headers);
    expect(headers.get("x-admin-key")).toBe(KEY);
    expect([...headers.keys()].filter((k) => k === "origin" || k.startsWith("sec-fetch") || k === "cookie")).toEqual([]);
  });

  it("leaves platform out for all platforms (never null)", async () => {
    const { impl, calls } = fakeFetch(200, dashboardFixture(REQ));
    await loadDashboard(dashRequest(rangeOf("7", new Date("2026-12-07T12:00:00Z")), null), { env: ENV, fetchImpl: impl });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ from: "2026-12-01", to: "2026-12-07" });
  });

  it("is not configured without moodbow's URL and key, and then calls nothing", async () => {
    const { impl, calls } = fakeFetch(200, {});
    for (const env of [{}, { ...ENV, ADMIN_SUGGESTIONS_KEY_MOODBOW: "short" }, { ...ENV, ADMIN_SUGGESTIONS_URL_MOODBOW: "http://example-ref.supabase.co" }]) {
      expect(await loadDashboard(REQ, { env: env as NodeJS.ProcessEnv, fetchImpl: impl })).toEqual({ ok: false, error: "not_configured" });
    }
    expect(calls).toEqual([]);
  });

  it("passes the function's error codes through, and anything else is bad_answer", async () => {
    for (const code of ["invalid_value", "unauthorized", "forbidden", "rate_limited", "failed", "not_configured"]) {
      const { impl } = fakeFetch(code === "rate_limited" ? 429 : 400, { error: code });
      expect(await loadDashboard(REQ, { env: ENV, fetchImpl: impl })).toEqual({ ok: false, error: code });
    }
    const { impl } = fakeFetch(502, { error: "something else" });
    expect(await loadDashboard(REQ, { env: ENV, fetchImpl: impl })).toEqual({ ok: false, error: "bad_answer" });
  });

  it("refuses a 200 that doesn't match the contract (e.g. a renamed pet counter)", async () => {
    const d = dashboardFixture(REQ) as unknown as { pets: { per_pet: Record<string, unknown>[] } };
    d.pets.per_pet = d.pets.per_pet.map(({ wanted, ...rest }) => ({ ...rest, locked: wanted }));
    const { impl } = fakeFetch(200, d);
    expect(await loadDashboard(REQ, { env: ENV, fetchImpl: impl })).toEqual({ ok: false, error: "bad_answer" });
  });

  it("is network when the call throws", async () => {
    const impl = vi.fn(async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect(await loadDashboard(REQ, { env: ENV, fetchImpl: impl })).toEqual({ ok: false, error: "network" });
  });

  it("answers from fixtures with ADMIN_SUGGESTIONS_FIXTURES=1 off Production, and never on Production", async () => {
    const { impl, calls } = fakeFetch(200, {});
    const off = await loadDashboard(REQ, { env: { ADMIN_SUGGESTIONS_FIXTURES: "1", VERCEL_ENV: "preview" } as unknown as NodeJS.ProcessEnv, fetchImpl: impl });
    expect(off).toMatchObject({ ok: true, fixtures: true });
    expect(calls).toEqual([]);
    const prod = await loadDashboard(REQ, { env: { ADMIN_SUGGESTIONS_FIXTURES: "1", VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv, fetchImpl: impl });
    expect(prod).toEqual({ ok: false, error: "not_configured" });
  });
});

// The function, answering each request for its own days. What it says of the clock, one answer after the other (the last
// one from then on): its minutes east of UTC, "none" as before the database step, or "down" for no answer at all.
function fakeFunction(...clocks: (number | "none" | "down")[]) {
  const asked: DashRequest[] = [];
  const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const req = JSON.parse(String(init?.body)) as DashRequest;
    const clock = clocks[Math.min(asked.length, clocks.length - 1)];
    asked.push(req);
    if (clock === "down") throw new TypeError("fetch failed");
    const d = dashboardFixture(req, clock !== "none");
    if (typeof clock === "number") d.people.clock = { offset_min: clock, from: "2026-12-20" };
    return new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { asked, deps: { env: ENV, fetchImpl } };
}
const day = (d: string): DashRequest => ({ from: d, to: d });

describe("which days are asked for", () => {
  beforeEach(() => {
    remembered.offset = 0;
    // 01:00 on 26 December at UTC+9, and still 25 December in UTC.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T16:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
    remembered.offset = 0;
  });

  it("an answer without a clock: UTC days, one request, also the next time", async () => {
    const { asked, deps } = fakeFunction("none");
    expect(await loadRange("1", null, deps)).toMatchObject({ range: { ...day("2026-12-25"), days: 1 }, result: { ok: true, fixtures: false } });
    expect(asked).toEqual([day("2026-12-25")]);
    await loadRange("yesterday", "ios", deps);
    expect(asked.slice(1)).toEqual([{ ...day("2026-12-24"), platform: "ios" }]);
  });

  it("a clock the server didn't know: the right days are asked for once more, and theirs is the answer", async () => {
    const { asked, deps } = fakeFunction(540);
    const { range, result } = await loadRange("7", "ios", deps);
    expect(asked).toEqual([{ from: "2026-12-19", to: "2026-12-25", platform: "ios" }, { from: "2026-12-20", to: "2026-12-26", platform: "ios" }]);
    expect(range).toEqual({ from: "2026-12-20", to: "2026-12-26", days: 7 });
    expect(result.ok && result.value.people.new_per_day.map((x) => x.day)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
  });

  it("the next view knows it already: one request, for the right days", async () => {
    const { asked, deps } = fakeFunction(540);
    await loadRange("1", null, deps);
    expect(asked).toEqual([day("2026-12-25"), day("2026-12-26")]);
    await loadRange("1", null, deps);
    await loadRange("yesterday", null, deps);
    expect(asked.slice(2)).toEqual([day("2026-12-26"), day("2026-12-25")]);
  });

  it("the same days by both clocks: the answer is here already, and the clock is remembered", async () => {
    vi.setSystemTime(new Date("2026-12-25T09:00:00Z"));
    const { asked, deps } = fakeFunction(540);
    await loadRange("1", null, deps);
    expect(asked).toEqual([day("2026-12-25")]);
    vi.setSystemTime(new Date("2026-12-25T16:00:00Z"));
    await loadRange("1", null, deps);
    expect(asked.slice(1)).toEqual([day("2026-12-26")]);
  });

  it("never a third request: a second answer with yet another clock is drawn as it is", async () => {
    const { asked, deps } = fakeFunction(540, -300);
    const { range, result } = await loadRange("1", null, deps);
    expect(asked).toEqual([day("2026-12-25"), day("2026-12-26")]);
    expect(range).toEqual({ ...day("2026-12-26"), days: 1 });
    expect(result.ok && result.value.people.clock?.offset_min).toBe(-300);
    // The next view goes by the last answer.
    await loadRange("1", null, deps);
    expect(asked.slice(2)).toEqual([day("2026-12-25")]);
  });

  it("the second request fails: so does the load, and the next view asks for the right days at once", async () => {
    const { asked, deps } = fakeFunction(540, "down", 540);
    expect(await loadRange("1", null, deps)).toEqual({ range: { ...day("2026-12-26"), days: 1 }, result: { ok: false, error: "network" } });
    expect(asked).toEqual([day("2026-12-25"), day("2026-12-26")]);
    expect((await loadRange("1", null, deps)).result.ok).toBe(true);
    expect(asked.slice(2)).toEqual([day("2026-12-26")]);
  });

  it("the first request fails: nothing more is asked, and the clock isn't forgotten", async () => {
    remembered.offset = 540;
    const { asked, deps } = fakeFunction("down", 540);
    expect(await loadRange("1", null, deps)).toEqual({ range: { ...day("2026-12-26"), days: 1 }, result: { ok: false, error: "network" } });
    expect(asked).toEqual([day("2026-12-26")]);
    await loadRange("1", null, deps);
    expect(asked.slice(1)).toEqual([day("2026-12-26")]);
  });

  it("the clock is gone from the answer (the database step undone): back to UTC days the same way", async () => {
    remembered.offset = 540;
    const { asked, deps } = fakeFunction("none");
    expect((await loadRange("1", null, deps)).range).toEqual({ ...day("2026-12-25"), days: 1 });
    expect(asked).toEqual([day("2026-12-26"), day("2026-12-25")]);
    await loadRange("1", null, deps);
    expect(asked.slice(2)).toEqual([day("2026-12-25")]);
  });

  it("a clock that can't be: UTC days, in one request", async () => {
    for (const bad of [9999, 841, -721, 540.5]) {
      const { asked, deps } = fakeFunction(bad);
      expect((await loadRange("1", null, deps)).result.ok, String(bad)).toBe(true);
      expect(asked, String(bad)).toEqual([day("2026-12-25")]);
    }
  });

  it("the made-up answers go the same way", async () => {
    const deps = { env: { ADMIN_SUGGESTIONS_FIXTURES: "1", VERCEL_ENV: "preview" } as unknown as NodeJS.ProcessEnv };
    const { range, result } = await loadRange("1", null, deps);
    expect(range).toEqual({ ...day("2026-12-26"), days: 1 });
    expect(result).toEqual({ ok: true, value: dashboardFixture(day("2026-12-26")), fixtures: true });
  });
});

describe("the contract helpers", () => {
  it("every fixture passes the answer check, for each platform and range", () => {
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
      for (const p of [null, "android", "ios"] as const) {
        expect(isDashboard(dashboardFixture(dashRequest(rangeOf(days, new Date("2026-12-25T00:00:00Z")), p))), `${days} ${p}`).toBe(true);
      }
    }
  });

  it("the paws groups are all six or all four, never a mix or a part of either", () => {
    const f = dashboardFixture(REQ);
    const six = { "0": 1, "1-3": 2, "4-6": 3, "7-10": 4, "11-13": 5, "14+": 6 }, four = { "0": 1, "1-9": 2, "10-49": 3, "50+": 4 };
    const ok = (balances: object) => isDashboard({ ...f, paws: { ...f.paws, balances } });
    expect(ok(six)).toBe(true);
    expect(ok(four)).toBe(true);
    for (const bad of [{ ...six, ...four }, { ...six, "50+": 1 }, { ...four, "14+": 1 }, { "0": 1, "1-3": 2, "10-49": 3, "50+": 4 }, { "0": 1, "1-3": 2 }, {}]) expect(ok(bad), Object.keys(bad).join(" ")).toBe(false);
  });

  it("the keys that came with the clock: not needed, but of the right type when they're there", () => {
    const f = dashboardFixture(REQ);
    const people = (part: object) => isDashboard({ ...f, people: { ...f.people, ...part } });
    const pets = (part: object) => isDashboard({ ...f, pets: { ...f.pets, ...part } });
    expect(isDashboard(dashboardFixture(REQ, false))).toBe(true);
    for (const good of [{ clock: { offset_min: 0, from: null } }, { clock: { offset_min: 9999, from: "2026-12-20" } }, { new_countries: [] }, { trials_started: 0 }]) expect(people(good), JSON.stringify(good)).toBe(true);
    for (const bad of [
      { clock: null }, { clock: 540 }, { clock: [] }, { clock: {} }, { clock: { offset_min: 540 } }, { clock: { offset_min: "540", from: null } }, { clock: { offset_min: null, from: null } },
      { clock: { offset_min: 540, from: 20261220 } }, { clock: { offset_min: 540, from: "20 Dec" } },
      { new_countries: null }, { new_countries: {} }, { new_countries: [{ country: "BR" }] }, { new_countries: [{ country: 1, n: 1 }] }, { new_countries: [{ country: "BR", n: "1" }] },
      { trials_started: null }, { trials_started: "3" },
    ]) expect(people(bad), JSON.stringify(bad)).toBe(false);
    expect(pets({ got: [] })).toBe(true);
    for (const bad of [{ got: null }, { got: {} }, { got: [{ pet: "bo", how: "legacy", n: 1 }] }, { got: [{ pet: "bo", how: "paws" }] }, { got: [{ how: "paws", n: 1 }] }]) expect(pets(bad), JSON.stringify(bad)).toBe(false);
  });

  it("the five keys that came after it: each can be missing by itself, but is of the right type when it's there", () => {
    const f = dashboardFixture(REQ);
    const by_plan = { yearly: 1, monthly: 2, other: 3 }, by_store = { play: 1, apple: 2, stripe: 3 };
    const held = { "0": 1, "1-3": 2, "4-6": 3, "7-10": 4, "11-13": 5, "14+": 6 };
    const back = { day: "2026-12-24", new_users: 5, old_enough_1d: 5, came_back_1d: 2, old_enough_3d: 0, came_back_3d: 0, old_enough_7d: 0, came_back_7d: 0 };
    const KEYS: ["people" | "activity" | "pets" | "paws", string, unknown[], unknown[]][] = [
      ["people", "trials", [{ by_plan, by_store }],
        [null, 3, [], {}, { by_plan }, { by_store }, { by_plan: { yearly: 1, monthly: 2 }, by_store }, { by_plan: { ...by_plan, other: "3" }, by_store }, { by_plan, by_store: { play: 1, apple: 2 } }, { by_plan, by_store: { ...by_store, stripe: null } }]],
      ["activity", "active_countries", [[], [{ country: "not set", n: 1 }]], [null, {}, 3, [{ country: "BR" }], [{ country: 1, n: 1 }], [{ country: "BR", n: "1" }]]],
      ["activity", "came_back", [[], [back]], [null, {}, 3, [{ ...back, day: "24 Dec" }], [{ ...back, new_users: "5" }], [{ ...back, old_enough_3d: null }], [{ ...back, came_back_7d: undefined }], [{ day: back.day, new_users: 5 }]]],
      ["pets", "in_use", [[], [{ pet: "bo", n: 1 }]], [null, {}, 3, [{ pet: "bo" }], [{ n: 1 }], [{ pet: "bo", n: "1" }]]],
      // The six groups only: the four older ones were never in it.
      ["paws", "held", [held], [null, [], {}, { ...held, "14+": "6" }, { ...held, "50+": 1 }, { "0": 1, "1-3": 2 }, { "0": 1, "1-9": 2, "10-49": 3, "50+": 4 }]],
    ];
    for (const [section, key, good, bad] of KEYS) {
      const ok = (value: unknown) => isDashboard({ ...f, [section]: { ...f[section], [key]: value } });
      expect(Object.keys(f[section]), key).toContain(key);
      for (const value of [undefined, ...good]) expect(ok(value), `${key} ${JSON.stringify(value)}`).toBe(true);
      for (const value of bad) expect(ok(value), `${key} ${JSON.stringify(value)}`).toBe(false);
    }
  });

  it("the made-up numbers add up as the real ones do, for each platform and range", () => {
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    for (const days of ["1", "yesterday", "3", "7", "30", "90"]) {
      for (const p of [null, "android", "ios"] as const) {
        const { people, activity, pets, paws } = dashboardFixture(dashRequest(rangeOf(days, new Date("2026-12-25T00:00:00Z")), p));
        const at = `${days} ${p}`;
        // The free trials, by plan and by store.
        expect(people.trials_started, at).toBeGreaterThan(0);
        expect(sum(Object.values(people.trials!.by_plan)), at).toBe(people.trials_started);
        expect(sum(Object.values(people.trials!.by_store)), at).toBe(people.trials_started);
        // The people active in the range, by country and by their paws: on one day that day's, on more no fewer than on its
        // busiest one and no more than all its days together.
        const active = sum(activity.active_countries!.map((c) => c.n)), perDay = activity.active_per_day.map((x) => x.n);
        expect(sum(Object.values(paws.held!)), at).toBe(active);
        expect(active, at).toBeGreaterThanOrEqual(Math.max(...perDay));
        expect(active, at).toBeLessThanOrEqual(sum(perDay));
        for (const n of [...Object.values(people.trials!.by_plan), ...Object.values(people.trials!.by_store), ...Object.values(paws.held!), ...pets.in_use!.map((x) => x.n)]) expect(n >= 0 && Number.isInteger(n), `${at} ${n}`).toBe(true);
        // Who came back: a row for each day, of no more people than joined on it; nobody counts before they're old enough.
        expect(activity.came_back!.map((b) => b.day), at).toEqual(people.new_per_day.map((x) => x.day));
        activity.came_back!.forEach((b, i) => {
          const joined = people.new_per_day[i]!;
          expect(b.new_users, at).toBeLessThanOrEqual(joined.guest + joined.email);
          for (const n of BACK_AFTER) {
            const old = b[`old_enough_${n}d` as const], back = b[`came_back_${n}d` as const];
            expect(Number.isInteger(back) && 0 <= back && back <= old && old <= b.new_users, `${at} ${b.day} ${n}`).toBe(true);
          }
        });
      }
    }
  });

  it("a wrong one makes the whole answer a bad one", async () => {
    const f = dashboardFixture(REQ);
    const { impl } = fakeFetch(200, { ...f, people: { ...f.people, trials_started: "3" } });
    expect(await loadDashboard(REQ, { env: ENV, fetchImpl: impl })).toEqual({ ok: false, error: "bad_answer" });
  });

  it("the clock is whole minutes from -720 to 840; anything else, or no clock, is UTC", () => {
    for (const min of [-720, -300, 0, 540, 840]) expect(offsetOf({ offset_min: min, from: null }), String(min)).toBe(min);
    for (const min of [-721, 841, 9999, 540.5]) expect(offsetOf({ offset_min: min, from: "2026-12-20" }), String(min)).toBe(0);
    expect(offsetOf(undefined)).toBe(0);
  });

  it("ranges are 1 (today) / 3 / 7 / 30 / 90 days counting both ends, anything unknown 30, and well inside the function's 120", () => {
    const now = new Date("2026-12-25T23:59:00Z");
    expect(rangeOf("1", now)).toEqual({ from: "2026-12-25", to: "2026-12-25", days: 1 });
    expect(rangeOf("3", now)).toEqual({ from: "2026-12-23", to: "2026-12-25", days: 3 });
    expect(rangeOf("7", now)).toEqual({ from: "2026-12-19", to: "2026-12-25", days: 7 });
    expect(rangeOf("90", now)).toEqual({ from: "2026-09-27", to: "2026-12-25", days: 90 });
    for (const other of ["365", "2", "01", "1.0", "", "Yesterday"]) expect(rangeOf(other, now).days, other).toBe(30);
    expect(rangeOf(undefined, now).days).toBe(30);
  });

  it("yesterday is the whole UTC day before today, at both ends of the day and over a new month and year", () => {
    const days = (now: string) => rangeOf("yesterday", new Date(now));
    for (const now of ["2026-12-25T00:00:00Z", "2026-12-25T23:59:59Z"]) expect(days(now), now).toEqual({ from: "2026-12-24", to: "2026-12-24", days: "yesterday" });
    expect(days("2027-01-01T00:00:01Z")).toEqual({ from: "2026-12-31", to: "2026-12-31", days: "yesterday" });
    expect(days("2028-03-01T00:00:01Z")).toEqual({ from: "2028-02-29", to: "2028-02-29", days: "yesterday" });
    expect(dashRequest(days("2026-12-25T09:00:00Z"), "ios")).toEqual({ from: "2026-12-24", to: "2026-12-24", platform: "ios" });
  });

  it("with a clock, today is its day: at UTC+9 the next one begins at 15:00 UTC", () => {
    const days = (picked: string, now: string, offset = 540) => {
      const { from, to } = rangeOf(picked, new Date(now), offset);
      return [from, to];
    };
    expect(days("1", "2026-12-25T14:59:59Z")).toEqual(["2026-12-25", "2026-12-25"]);
    expect(days("1", "2026-12-25T15:00:00Z")).toEqual(["2026-12-26", "2026-12-26"]);
    expect(days("yesterday", "2026-12-25T14:59:59Z")).toEqual(["2026-12-24", "2026-12-24"]);
    expect(days("yesterday", "2026-12-25T15:00:00Z")).toEqual(["2026-12-25", "2026-12-25"]);
    expect(days("7", "2026-12-31T15:00:00Z")).toEqual(["2026-12-26", "2027-01-01"]);
    // West of UTC it begins later.
    expect(days("1", "2026-12-25T04:59:59Z", -300)).toEqual(["2026-12-24", "2026-12-24"]);
    expect(days("1", "2026-12-25T05:00:00Z", -300)).toEqual(["2026-12-25", "2026-12-25"]);
  });

  it("platform is android, ios or nothing", () => {
    expect(platformOf("android")).toBe("android");
    expect(platformOf("ios")).toBe("ios");
    expect(platformOf("web")).toBeNull();
    expect(platformOf(undefined)).toBeNull();
  });
});
