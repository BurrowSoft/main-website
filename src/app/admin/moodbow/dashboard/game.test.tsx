// The pet adventure's two cards, as the server sends them: the numbers, the lists, and what they say without any. All made up.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Dashboard, type DashRequest, type Game, isDashboard } from "@/lib/admin/dashboard/contract";
import { dashboardFixture } from "@/lib/admin/dashboard/fixtures";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("./actions", () => ({ orderAction: async () => "" }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));
let game: Game | undefined;
vi.mock("@/lib/admin/dashboard/fixtures", async (original) => {
  const { dashboardFixture } = await original<typeof import("@/lib/admin/dashboard/fixtures")>();
  return { dashboardFixture: (req: DashRequest): Dashboard => ({ ...dashboardFixture(req), adventure: game }) };
});

const GAME: Game = {
  ever: 42, reached: [{ from: 1, to: 5, n: 41 }, { from: 6, to: 10, n: 1 }],
  levels: [{ level: 1, won: 51, lost: 4 }, { level: 2, won: 1, lost: 299 }, { level: 3, won: 0, lost: 2 }],
  weapons: [{ weapon: "sword", n: 1210 }, { weapon: "spoon", n: 1 }],
  players: 18, used: 240, player_days: 40,
  sittings: [{ from: 1, to: 2, n: 20 }, { from: 3, to: 5, n: 25 }, { from: 6, to: 9, n: 10 }, { from: 10, to: null, n: 4 }],
  empty: 9, changed: 5, short: 7,
};
const NONE: Game = { ever: 0, reached: [], levels: [], weapons: [], players: 0, used: 0, player_days: 0, sittings: GAME.sittings.map((x) => ({ ...x, n: 0 })), empty: 0, changed: 0, short: 0 };

beforeEach(() => {
  game = GAME;
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
});
afterEach(() => vi.unstubAllEnvs());

const html = async (days: string, platform?: string) => renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({ days, platform }) }));
const words = (x: string) => x.replace(/<[^>]*>/g, "|").replace(/\|+/g, "|").replace(/&#x27;/g, "'").replace(/^\||\|$/g, "");
// Both cards: the one of the days picked, and the one of all so far.
const cards = async (days = "30", platform?: string) => {
  const found = [...(await html(days, platform)).matchAll(/<section[^>]*><h3>The pet adventure([ ,(][^<]*)<\/h3>[\s\S]*?<\/section>/g)];
  expect(found).toHaveLength(2);
  return { picked: found[0]?.[0] ?? "", soFar: found[1]?.[0] ?? "" };
};
const list = (part: string, name: string) =>
  [...(part.split(`aria-label="${name}">`)[1]?.split("</table>")[0] ?? "").matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => words(m[1] ?? ""));

describe("the pet adventure", () => {
  it("the numbers of the days picked, each saying what it counts", async () => {
    const { picked } = await cards();
    expect(words(picked)).toContain("The pet adventure (last 30 days)");
    for (const tile of ["People who played|18|used stamina at least once", "Stamina per player and day|6.0|on days they played; 240 in all", "Times they played|59|",
      "Ran out of stamina|9|15% of the times they played", "Not enough to start|7|taps on Start with too little stamina for the level"]) expect(words(picked)).toContain(tile);
    expect(list(picked, "Stamina used each time they played")).toEqual(["Stamina|Times", "1–2|20", "3–5|25", "6–9|10", "10 or more|4"]);
    expect(list(picked, "When a pet ran out of stamina")).toEqual(["What they did|Times", "Went on with another pet|5", "Stopped|4"]);
  });

  it("all so far: levels in steps, fights per level and per weapon; a count of one shows, and an unknown weapon as its id", async () => {
    const { soFar } = await cards();
    expect(words(soFar)).toContain("42 people have a saved game.");
    expect(list(soFar, "Highest level reached")).toEqual(["Level|People", "1–5|41", "6–10|1"]);
    expect(list(soFar, "Wins and losses by level")).toEqual(["Level|Won|Lost|Won, in %", "1|51|4|93%", "2|1|299|<1%".replace("<", "&lt;"), "3|0|2|0%"]);
    expect(list(soFar, "Fights by weapon")).toEqual(["Weapon|Fights", "Sword|1,210", "spoon|1"]);
  });

  it.each([["no answer about it", undefined], ["nobody played", NONE]])("%s: both cards say there is no data yet, and draw nothing", async (_, none) => {
    game = none;
    for (const part of Object.values(await cards())) {
      expect(part).toContain(">No data yet.</p>");
      expect(part).not.toContain("data-chart");
      expect(part).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it("played before, but not in these days: the first card says so, the other keeps its numbers", async () => {
    game = { ...NONE, ever: 1, reached: [{ from: 1, to: 5, n: 1 }] };
    const { picked, soFar } = await cards("7");
    expect(picked).toContain(">Nothing in the last 7 days.</p>");
    expect(words(soFar)).toContain("1 person has a saved game.");
    expect(list(soFar, "Highest level reached")).toEqual(["Level|People", "1–5|1"]);
    expect(soFar).not.toMatch(/Wins and losses by level|Fights by weapon/);
  });

  it("only taps without enough stamina: no average and no share out of nothing", async () => {
    game = { ...NONE, ever: 1, short: 2 };
    const { picked } = await cards("1");
    expect(words(picked)).toContain("Not enough to start|2|");
    expect(words(picked)).toContain("Stamina per player and day|–|");
    expect(picked).not.toMatch(/NaN|Infinity|When a pet ran out/);
  });

  it("says that it ignores the platform filter, and only for 90 days that older days are not complete", async () => {
    const note = "this card ignores the platform filter", old = "the older days are not complete";
    for (const part of Object.values(await cards("30", "android"))) expect(part).toContain(note);
    for (const part of Object.values(await cards("30"))) expect(part).not.toContain(note);
    expect((await cards("30")).picked).not.toContain(old);
    expect((await cards("90")).picked).toContain(old);
  });

  it("an answer with a wrong part of it isn't taken; one without it is", () => {
    const answer = dashboardFixture({ from: "2026-12-01", to: "2026-12-30" });
    expect(isDashboard({ ...answer, adventure: GAME })).toBe(true);
    expect(isDashboard({ ...answer, adventure: NONE })).toBe(true);
    expect(isDashboard({ ...answer, adventure: undefined })).toBe(true);
    const bad: unknown[] = [null, [], ...Object.keys(GAME).map((k) => ({ ...GAME, [k]: undefined })), { ...GAME, levels: [{ level: 1, won: 1 }] }, { ...GAME, weapons: [{ weapon: 1, n: 1 }] },
      { ...GAME, reached: [{ from: 1, to: null, n: 1 }] }, { ...GAME, sittings: [{ from: 1, to: "2", n: 1 }] }];
    for (const x of bad) expect(isDashboard({ ...answer, adventure: x }), JSON.stringify(x)?.slice(0, 80)).toBe(false);
  });
});
