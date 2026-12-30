// The words of the "What people buy" card, the answer check of its key, and the made-up numbers behind it.
import { describe, expect, it } from "vitest";
import { type Dashboard, isDashboard } from "./contract";
import { dashboardFixture } from "./fixtures";
import { dollars, packName, paid, placeName, spentName } from "./shop";

describe("the shop's words", () => {
  it("packs and places, and an unknown one as itself", () => {
    expect(["paws_10", "paws_25", "paws_50", "paws_100", "gift_box"].map(packName)).toEqual(["10 paws", "25 paws", "50 paws", "100 paws", "gift_box"]);
    expect(["paws", "room", "scenario", "pets", "themes", "feelings", "tones", "plus", "other", "moonbase"].map(placeName))
      .toEqual(["Paw counter", "Room", "Scenarios", "Pets", "Themes", "Feelings", "Tone", "Plus page", "Somewhere else", "moonbase"]);
  });

  it.each([
    ["pet", "monkey", null, null, "Pet: Mango"],
    ["pet", "newpet", null, null, "Pet: newpet"],
    ["item", "unlock.feelings", "All feelings", "unlock", "All feelings"],
    ["item", "unlock.theme.one", "First theme", "theme", "Theme: First theme"],
    ["item", "bo.color.2", "Mint", "color", "Color: Bo, Mint"],
    ["item", "monkey.x.nearby", "Big ball", "object", "Object: Big ball (Mango)"],
    ["item", "monkey.x.neck", "Red scarf", "wearable", "Wearable: Red scarf (Mango)"],
    ["item", "monkey.x.neck", null, "wearable", "monkey.x.neck"],
    ["item", "monkey.x.neck", "Red scarf", null, "monkey.x.neck"],
  ] as const)("%s %s, %s, %s is %s", (kind, id, name, what, words) => {
    expect(spentName({ kind, id, name, what, paws: 1, times: 1 })).toBe(words);
  });

  it("money: dollars with their cents, and each currency with its own decimals, known or not", () => {
    expect([dollars(24558), dollars(0), dollars(123456)]).toEqual(["$245.58", "$0.00", "$1,234.56"]);
    expect([paid(28_710_000, "EUR"), paid(7_200_000_000, "JPY"), paid(5_000_000, "??")]).toEqual(["€28.71", "¥7,200", "5 ??"]);
  });
});

describe("the shop's key", () => {
  const answer = dashboardFixture({ from: "2026-12-01", to: "2026-12-30" });

  it("is there in the made-up numbers, and an answer without it is good too", () => {
    expect(answer.shop).toBeDefined();
    expect(isDashboard(answer)).toBe(true);
    expect(isDashboard({ ...answer, shop: undefined })).toBe(true);
    const packs = (rows: unknown) => isDashboard({ ...answer, paws: { ...answer.paws, packs: rows } });
    expect([[], [{ day: "2026-12-24", bought: 1, refunded: 0 }]].map(packs)).toEqual([true, true]);
    expect([null, [{ day: "2026-12-24", bought: "1", refunded: 0 }], [{ day: "2026-12-24", bought: 1 }]].map(packs)).toEqual([false, false, false]);
  });

  it("with a part missing or of another type, the whole answer is refused", () => {
    const shop = answer.shop!;
    const bad: unknown[] = [null, [], ...Object.keys(shop).map((k) => ({ ...shop, [k]: undefined })),
      { ...shop, packs: [{ pack: "paws_10", sold: 1 }] }, { ...shop, spent: [{ kind: "chat", id: "x", name: null, what: null, paws: 1, times: 1 }] }, { ...shop, spent: [{ kind: "item", id: "x", name: "X", what: "hat", paws: 1, times: 1 }] }, { ...shop, spent: [{ kind: "item", id: "x", paws: 1, times: 1 }] }, { ...shop, places: [{ place: "room", opened: "1", bought: 0 }] },
      { ...shop, money: [{ currency: null, micros: 1, n: 1 }] }, { ...shop, refunded: { n: 1 } }];
    for (const x of bad) expect(isDashboard({ ...answer, shop: x } as unknown as Dashboard), JSON.stringify(x)?.slice(0, 80)).toBe(false);
  });

  it("the made-up numbers add up, however many days", () => {
    for (const [from, to] of [["2026-12-30", "2026-12-30"], ["2026-12-24", "2026-12-30"], ["2026-12-01", "2026-12-30"], ["2026-10-02", "2026-12-30"]] as const) {
      const { packs, places, money, buyers, again, spent, spent_from_packs } = dashboardFixture({ from, to }).shop!;
      const sold = packs.reduce((a, p) => a + p.sold, 0);
      expect(places.reduce((a, p) => a + p.bought, 0), from).toBe(sold);
      expect(money.reduce((a, m) => a + m.n, 0), from).toBeLessThanOrEqual(sold);
      expect(again, from).toBeLessThanOrEqual(buyers);
      expect(buyers, from).toBeLessThanOrEqual(sold);
      expect(places.every((p) => p.opened >= p.bought && p.bought >= 0), from).toBe(true);
      expect(spent_from_packs, from).toBeLessThanOrEqual(spent.reduce((a, x) => a + x.paws, 0));
    }
  });
});
