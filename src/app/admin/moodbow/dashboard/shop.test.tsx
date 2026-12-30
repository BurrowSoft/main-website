// The "What people buy" card, as the server sends it: its numbers, its lists and their order, and when it isn't there.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard, DashRequest, Shop } from "@/lib/admin/dashboard/contract";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("./actions", () => ({ orderAction: async () => "" }));
vi.mock("../../suggestions/SignOutButton", () => ({ SignOutButton: () => null }));
let shop: Shop | undefined;
vi.mock("@/lib/admin/dashboard/fixtures", async (original) => {
  const { dashboardFixture } = await original<typeof import("@/lib/admin/dashboard/fixtures")>();
  return { dashboardFixture: (req: DashRequest): Dashboard => ({ ...dashboardFixture(req), shop }) };
});

const SHOP: Shop = {
  packs: [{ pack: "paws_10", sold: 16, usd_cents: 4784 }, { pack: "paws_25", sold: 19, usd_cents: 11381 }, { pack: "paws_50", sold: 7, usd_cents: 6993 }],
  money: [{ currency: "JPY", micros: 7_200_000_000, n: 4 }, { currency: "EUR", micros: 28_710_000, n: 9 }],
  buyers: 31,
  again: 8,
  refunded: { n: 1, usd_cents: 799 },
  places: [{ place: "tones", opened: 9, bought: 0 }, { place: "pets", opened: 118, bought: 30 }, { place: "themes", opened: 74, bought: 12 }],
  spent: [{ kind: "item", id: "bo.color.2", name: "Mint", what: "color", paws: 35, times: 5 }, { kind: "item", id: "unlock.feelings", name: "All feelings", what: "unlock", paws: 90, times: 3 }, { kind: "pet", id: "fen", name: null, what: null, paws: 182, times: 13 }, { kind: "pet", id: "kuma", name: null, what: null, paws: 35, times: 5 }],
  spent_from_packs: 200,
  unknown_packs: 0,
  refunds_checked_at: new Date(Date.now() - 5 * 3_600_000 - 60_000).toISOString(),
};
const NONE: Shop = { packs: [], money: [], buyers: 0, again: 0, refunded: { n: 0, usd_cents: 0 }, places: [], spent: [], spent_from_packs: 0, unknown_packs: 0, refunds_checked_at: null };

beforeEach(() => {
  shop = SHOP;
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
});
afterEach(() => vi.unstubAllEnvs());

const html = async (days: string, platform?: string) => renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({ days, platform }) }));
const card = async (days = "30", platform?: string) => (await html(days, platform)).match(/<section[^>]*><h3>What people buy[\s\S]*?<\/section>/)?.[0] ?? "";
const words = (x: string) => x.replace(/<[^>]*>/g, "|").replace(/\|+/g, "|").replace(/&#x27;/g, "'").replace(/^\||\|$/g, "");
// A list by its name: every row, the heading first.
const list = (part: string, name: string) =>
  [...(part.split(`aria-label="${name}">`)[1]?.split("</table>")[0] ?? "").matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => words(m[1] ?? ""));

describe("what people buy", () => {
  it("the five numbers, each saying what it counts", async () => {
    const part = await card();
    for (const tile of ["Sold for about|$231.58|at our US prices, the lower ones outside the USA and Europe; before Google's share and taxes", "Packs sold|42|those refunded later too", "People who bought|31|who still have an account",
      "Bought a second time|8|of them, two packs or more so far", "Refunded|1|$7.99, by the day of the refund"]) expect(words(part)).toContain(tile);
  });

  it("the packs in the answer's order, and the places by how often the shop was opened there", async () => {
    const part = await card();
    expect(list(part, "Packs")).toEqual(["Pack|Sold|About", "10 paws|16|$47.84", "25 paws|19|$113.81", "50 paws|7|$69.93"]);
    expect(list(part, "Where they opened the shop")).toEqual(["Place|Opened|Bought", "Pets|118|30", "Themes|74|12", "Tone|9|0"]);
  });

  it("what people paid: by currency, never added up, and for how many packs it's known", async () => {
    const name = "What people paid (known for 13 of 42 packs)";
    expect(list(await card(), name)).toEqual(["Currency|Packs|Paid", "EUR|9|€28.71", "JPY|4|¥7,200"]);
    shop = { ...SHOP, money: [{ currency: "EUR", micros: 100_000_000, n: 42 }] };
    expect(await card()).toContain("<h4>What people paid</h4>");
    shop = { ...SHOP, money: [{ currency: "other", micros: 0, n: 3 }, { currency: "JPY", micros: 1_800_000_000, n: 1 }] };
    expect(list(await card(), "What people paid (known for 4 of 42 packs)")).toEqual(["Currency|Packs|Paid", "JPY|1|¥1,800", "Small countries|3|not shown"]);
    shop = { ...SHOP, money: [] };
    expect(await card()).not.toContain("What people paid");
  });

  it("what the paws went to: the most paws first, then by name, a bar each, and how many were bought", async () => {
    const part = await card();
    expect(list(part, "What the paws went to")).toEqual(["Item|Paws|Times", "Pet: Fen|182|13", "All feelings|90|3", "Color: Bo, Mint|35|5", "Pet: Kuma|35|5"]);
    expect([...part.matchAll(/<i aria-hidden="true" style="width:([0-9.]+)%/g)].map((m) => m[1])).toEqual(["100", "49.451", "19.231", "19.231"]);
    expect(words(part)).toContain("Of these 342 paws, 200 were bought and 142 came from check-ins and gifts. Earned and given paws are used first.");
  });

  it("a long list: 15 rows, and all the others behind one closed line, none added up", async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: "pet" as const, id: `p${String(i).padStart(2, "0")}`, name: null, what: null, paws: 100 - i, times: 1 }));
    shop = { ...SHOP, spent: many(40) };
    const part = await card();
    expect(list(part, "What the paws went to")).toHaveLength(16);
    expect(list(part, "What the paws went to: the others")).toHaveLength(26);
    expect(part).toMatch(/<details class="[^"]*"><summary>The other 25<\/summary>/);
    // One row more than 15 isn't worth a line of its own.
    shop = { ...SHOP, spent: many(16) };
    expect(await card()).not.toContain("<details");
  });

  it("the title has the days, and a picked platform changes nothing: the card says so", async () => {
    expect(await card("1")).toContain("<h3>What people buy (today)</h3>");
    expect(await card("yesterday")).toContain("<h3>What people buy (yesterday)</h3>");
    expect(await card("90")).toContain("<h3>What people buy (last 90 days)</h3>");
    expect(await card("30", "android")).toContain("this card ignores the platform filter.");
  });

  it("nothing opened, bought or spent: the card says so and has no list", async () => {
    shop = NONE;
    const part = await card("1");
    expect(part).toContain("Nothing so far today.");
    expect(part).not.toContain("<table");
  });

  it("only opened, only refunded or only spent is not nothing", async () => {
    for (const x of [{ places: [{ place: "room", opened: 1, bought: 0 }] }, { refunded: { n: 1, usd_cents: 399 } }, { spent: [{ kind: "pet" as const, id: "bo", name: null, what: null, paws: 3, times: 1 }] }]) {
      shop = { ...NONE, ...x };
      const part = await card("1");
      expect(part).not.toContain("Nothing so far");
      expect(part).not.toMatch(/undefined|NaN/);
    }
  });

  it("when refunds were last checked, with a warning after two days or if never", async () => {
    expect(await card()).toContain("Refunds at Google were last checked 5 hours ago.</p>");
    expect(await card()).not.toContain('role="alert"');
    for (const [at, words] of [[new Date(Date.now() - 73 * 3_600_000).toISOString(), "last checked 3 days ago. It should happen every day"], [null, "have never been checked. It should"]] as const) {
      shop = { ...SHOP, refunds_checked_at: at };
      const part = await card();
      expect(part).toContain(words);
      expect(part).toContain('role="alert"');
      expect(part).toContain("If this stays for another day, something has stopped.");
    }
  });

  it("never checked: no word about it until a pack was sold, refunded or paid for without being known", async () => {
    const spent = [{ kind: "pet" as const, id: "bo", name: null, what: null, paws: 3, times: 1 }];
    shop = { ...NONE, spent };
    const first = await card();
    expect(first).toContain("What the paws went to");
    expect(first).not.toContain('role="alert"');
    expect(first).not.toContain("Refunds at Google");
    for (const x of [{ packs: [{ pack: "paws_10", sold: 1, usd_cents: 399 }] }, { refunded: { n: 1, usd_cents: 399 } }, { unknown_packs: 1 }]) {
      shop = { ...NONE, spent, ...x } as Shop;
      expect(await card()).toContain('role="alert">Refunds at Google have never been checked.');
    }
  });

  it("a paid pack our server doesn't know is an alert, never silent, also when nothing else was sold", async () => {
    expect(await card()).not.toContain("doesn&#x27;t know");
    for (const base of [SHOP, NONE]) {
      shop = { ...base, unknown_packs: 2, refunds_checked_at: SHOP.refunds_checked_at };
      expect(await card()).toMatch(/role="alert">2 purchases were paid for a pack our server doesn&#x27;t know\. No paws were given\./);
    }
    shop = { ...SHOP, unknown_packs: 1 };
    expect(await card()).toContain("1 purchase was paid for a pack");
  });

  it("until the database has it, there's no card and no word about it", async () => {
    shop = undefined;
    const out = await html("30");
    expect(out).toContain("New people per day");
    expect(out).not.toMatch(/What people buy|Packs sold|order number|undefined|NaN/);
  });
});
