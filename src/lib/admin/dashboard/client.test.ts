// The dashboard client, server to server, against a fake function; plus the contract check and the fixtures.
import { describe, expect, it, vi } from "vitest";
import { loadDashboard } from "./client";
import { type DashRequest, dashRequest, isDashboard, platformOf, rangeOf } from "./contract";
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

  it("platform is android, ios or nothing", () => {
    expect(platformOf("android")).toBe("android");
    expect(platformOf("ios")).toBe("ios");
    expect(platformOf("web")).toBeNull();
    expect(platformOf(undefined)).toBeNull();
  });
});
