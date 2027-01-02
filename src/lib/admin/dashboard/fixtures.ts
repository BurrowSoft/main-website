// Made-up totals for walking the page with no keys (ADMIN_SUGGESTIONS_FIXTURES=1, never on Production). The same
// request always gives the same numbers. Nothing here is real data.
import type { BackAfter, ComeBack, DashRequest, Dashboard, Game, PerPet, Shop } from "./contract";

// A small fixed-seed generator, so the numbers are stable between renders and tests.
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

// Mondays from the week holding `from` through `to`.
function weeks(from: string, to: string): string[] {
  const start = new Date(`${from}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const out: string[] = [];
  for (let t = start.getTime(); t <= Date.parse(`${to}T00:00:00Z`); t += 7 * 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

const PETS = [
  "bo", "monkey", "shiba", "capybara", "mangotree", "kuma", "penguin", "chick", "moon", "mochi", "hamster", "fen", "sunface", "momo",
  "tama", "siamese", "miso", "pip", "sage", "lumi", "ghost", "sprout", "truffle", "biscuit", "hen", "pico", "arco",
];
// Where people are. The last three have few accounts in all: the list of those, below, doesn't name them.
const COUNTRIES = [
  "BR", "US", "ID", "VN", "DE", "not set", "IN", "MX", "FR", "ES", "JP", "GB", "PH", "IT", "CA", "AU", "NL", "PT", "TR", "KR", "AR",
  "CO", "PL", "CL", "MY", "PE", "ZA", "SE", "EG", "CZ", "RO", "AT", "CH", "NG", "SG", "KE", "NZ", "IS",
];

// So many over the rows, each in one of them: a part of those left in each row (a quarter, say), and what's left after that in
// the last.
function split(all: number, into: number, part = 4): number[] {
  let left = all;
  return Array.from({ length: into }, (_, i) => {
    const n = i < into - 1 ? Math.ceil(left / part) : left;
    left -= n;
    return n;
  });
}

function inCountries(people: number): { country: string; n: number }[] {
  const parts = split(people, COUNTRIES.length, 8);
  return COUNTRIES.map((country, i) => ({ country, n: parts[i] ?? 0 })).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
}

// The numbers of the sketch for 30 days, and that part of them for fewer or more days. The sums go by the rows, so the card
// always adds up.
function shopIn(days: number): Shop {
  const part = (n: number) => Math.round((n * days) / 30);
  const packs = ([["paws_10", 16, 399], ["paws_25", 19, 799], ["paws_50", 5, 1299], ["paws_100", 2, 2399]] as const).map(([pack, n, cents]) => ({ pack, sold: part(n), usd_cents: part(n) * cents }));
  const sold = packs.reduce((a, p) => a + p.sold, 0);
  // Every pack was bought from somewhere: the parts of the places are rounded, and the pets have what's left.
  const others = ([["themes", 74, 12], ["scenario", 61, 9], ["room", 52, 4], ["paws", 40, 2], ["feelings", 22, 1], ["tones", 9, 0], ["plus", 6, 0]] as const)
    .map(([place, opened, bought]) => ({ place, opened: part(opened), bought: Math.floor((bought * sold) / 42) }));
  const places = [{ place: "pets", opened: part(118), bought: sold - others.reduce((a, p) => a + p.bought, 0) }, ...others].map((p) => ({ ...p, opened: Math.max(p.opened, p.bought) }));
  const spent = ([
    ["item", "unlock.theme.one", "First theme", "theme", 30, 9], ["pet", "fen", null, null, 14, 13], ["item", "unlock.backgrounds", "All scenarios", "unlock", 15, 11],
    ["item", "unlock.theme.two", "Second theme", "theme", 30, 5], ["pet", "monkey", null, null, 14, 9], ["item", "unlock.feelings", "All feelings", "unlock", 30, 3],
    ["item", "monkey.x.nearby", "Big ball", "object", 3, 14], ["item", "bo.color.2", "Mint", "color", 7, 5], ["item", "monkey.x.neck", "Red scarf", "wearable", 2, 9],
    ["pet", "kuma", null, null, 7, 4], ["item", "unlock.tones", "All tones", "unlock", 30, 1], ["item", "fen.x.head", null, null, 2, 6],
  ] as const).map(([kind, id, name, what, price, n]) => ({ kind, id, name, what, paws: price * part(n), times: part(n) })).filter((x) => x.times > 0);
  const paid = [{ currency: "USD", n: packs[1]?.sold ?? 0, micros: (packs[1]?.usd_cents ?? 0) * 10_000 }, { currency: "EUR", n: part(9), micros: part(9) * 3_190_000 }, { currency: "JPY", n: part(4), micros: part(4) * 1_800_000_000 }];
  const all = spent.reduce((a, x) => a + x.paws, 0);
  return {
    packs, money: paid.filter((m) => m.n > 0), buyers: Math.ceil(sold * 0.73), again: Math.floor(sold * 0.19), refunded: { n: part(1), usd_cents: part(1) * 799 },
    places, spent, spent_from_packs: Math.floor(all * 0.64), unknown_packs: 0, refunds_checked_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  };
}

// Made up too: 30 days of play, and that part of them for fewer or more days. What is all so far stays the same.
function gameIn(days: number): Game {
  const part = (n: number) => Math.round((n * days) / 30);
  return {
    ever: 42, reached: [{ from: 1, to: 5, n: 30 }, { from: 6, to: 10, n: 12 }],
    levels: [[51, 4], [40, 9], [33, 12], [28, 15], [19, 21], [12, 8]].map(([won = 0, lost = 0], i) => ({ level: i + 1, won, lost })),
    weapons: [{ weapon: "sword", n: 121 }, { weapon: "wand", n: 70 }, { weapon: "bow", n: 38 }, { weapon: "staff", n: 23 }],
    players: Math.min(part(18), 42), used: part(240), player_days: part(40),
    sittings: [{ from: 1, to: 2, n: part(20) }, { from: 3, to: 5, n: part(25) }, { from: 6, to: 9, n: part(10) }, { from: 10, to: null, n: part(4) }],
    empty: part(9), changed: part(5), short: part(7),
  };
}

// ownerDay = false: the answer as it is before the clock, with none of the keys that came with it or after it.
export function dashboardFixture(req: DashRequest, ownerDay = true): Dashboard {
  const r = rng([...`${req.from}${req.to}${req.platform ?? ""}`].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const int = (lo: number, hi: number) => Math.floor(lo + r() * (hi - lo + 1));
  const ds = days(req.from, req.to);
  const share = req.platform === "android" ? 0.72 : req.platform === "ios" ? 0.28 : 1;
  const scaled = (n: number) => Math.round(n * share);

  const perPet: PerPet[] = PETS.map((pet, i) => ({
    pet,
    wanted: int(0, Math.max(6, 40 - i * 3)),
    plus_started: int(0, Math.max(1, 6 - Math.floor(i / 2))),
    looked_at: int(20, Math.max(40, 160 - i * 10)),
    chose: int(0, Math.max(4, 30 - i * 2)),
    hidden: int(0, 4),
    shown: int(0, 3),
  }));

  const d: Dashboard = {
    people: {
      accounts: { guest: 1840, email: 612 },
      new_per_day: ds.map((day) => ({ day, guest: int(8, 34), email: int(2, 12) })),
      onboarded_per_day: ds.map((day) => ({ day, n: int(6, 30) })),
    },
    activity: {
      active_per_day: ds.map((day) => ({ day, n: int(180, 320) })),
      per_week: weeks(req.from, req.to).map((week) => {
        const active = int(700, 1100);
        return { week, active, returning: Math.round(active * (0.45 + r() * 0.2)) };
      }),
    },
    plus: {
      plus_now: 143,
      trialing: 21,
      pending_cancel: 9,
      by_plan: { yearly: 88, monthly: 47, other: 8 },
      by_store: { play: 97, apple: 38, stripe: 8 },
      in_store_grace: 3,
      web_past_due: 1,
    },
    pets: {
      owned: [
        { pet: "bo", how: "legacy", n: 1310 },
        { pet: "bo", how: "starter", n: 402 },
        ...PETS.slice(1).flatMap((pet, i) => [
          { pet, how: "paws" as const, n: int(10, Math.max(30, 220 - i * 15)) },
          ...(i < 4 ? [{ pet, how: "starter" as const, n: int(20, 140 - i * 25) }] : []),
        ]),
      ],
      per_pet: perPet,
    },
    paws: {
      per_day: ds.map((day) => ({ day, earned: int(600, 1400), spent: int(200, 900), gifted: int(0, 40) })),
      balances: { "0": 310, "1-3": 410, "4-6": 290, "7-10": 380, "11-13": 140, "14+": 236 },
    },
    installs: {
      funnel: {
        first_open: scaled(1900),
        checkin_done: scaled(1610),
        checkin_skip: scaled(240),
        consent_shown: scaled(1580),
        consent_continue: scaled(1420),
        account_ok: scaled(1390),
      },
      versions: [
        { platform: "android" as const, version: "2.2.4", n: 4200 },
        { platform: "android" as const, version: "2.2.3", n: 1900 },
        { platform: "android" as const, version: "2.1.9", n: 700 },
        { platform: "android" as const, version: "1.4.6", n: 260 },
        { platform: "ios" as const, version: "2.0.1", n: 1500 },
        { platform: "ios" as const, version: "1.4.4", n: 380 },
      ].filter((v) => !req.platform || v.platform === req.platform),
    },
    countries: {
      countries: [
        { country: "TH", n: 520 },
        { country: "BR", n: 410 },
        { country: "US", n: 360 },
        { country: "ID", n: 240 },
        { country: "VN", n: 190 },
        { country: "DE", n: 88 },
        { country: "FR", n: 61 },
        { country: "ES", n: 40 },
        { country: "IN", n: 30 },
        { country: "CA", n: 31 },
        { country: "AU", n: 28 },
        { country: "MX", n: 26 },
        { country: "NL", n: 25 },
        { country: "PT", n: 23 },
        { country: "TR", n: 21 },
        { country: "JP", n: 20 },
        { country: "KR", n: 20 },
        { country: "AR", n: 18 },
        { country: "CO", n: 17 },
        { country: "PL", n: 15 },
        { country: "GB", n: 14 },
        { country: "CL", n: 13 },
        { country: "MY", n: 12 },
        { country: "PE", n: 11 },
        { country: "ZA", n: 10 },
        { country: "PH", n: 9 },
        { country: "SE", n: 9 },
        { country: "EG", n: 8 },
        { country: "CZ", n: 8 },
        { country: "RO", n: 7 },
        { country: "AT", n: 7 },
        { country: "IT", n: 6 },
        { country: "CH", n: 6 },
        { country: "NG", n: 6 },
        { country: "SG", n: 5 },
        { country: "not set", n: 120 },
        { country: "other", n: 18 },
      ],
      floor: 5,
    },
  };
  if (!ownerDay) return d;

  // Worked out from the numbers above, which stay as they were but for two: nobody joined on the sixth last day, and three people
  // on the one after it. The clock began three days before the last one asked for, so the last 7 days and more have earlier
  // days in them.
  const new_per_day = d.people.new_per_day.map((x, i) => (i === ds.length - 6 ? { ...x, guest: 0, email: 0 } : i === ds.length - 5 ? { ...x, guest: 2, email: 1 } : x));
  const from = new Date(Date.parse(`${req.to}T00:00:00Z`) - 3 * 86_400_000).toISOString().slice(0, 10);
  const new_countries = inCountries(new_per_day.reduce((a, x) => a + x.guest + x.email, 0));
  // A part of all they own, more of it in more days (a request has 120 at most).
  const got = d.pets.owned.flatMap(({ pet, how, n }) => (how === "legacy" ? [] : [{ pet, how, n: Math.ceil((n * ds.length) / 120) }]));

  // The free trials by plan and by store: twice the same ones. Those from the web are those with no plan known.
  const trials_started = 2 * ds.length;
  const web = Math.floor(trials_started / 10), monthly = Math.ceil(trials_started / 3), apple = Math.ceil(trials_started / 4);
  const trials = {
    by_plan: { yearly: trials_started - monthly - web, monthly, other: web },
    by_store: { play: trials_started - apple - web, apple, stripe: web },
  };
  // The people active in the range: those of its busiest day and some more for each other one, never more than have an
  // account. The same people by country and by the paws they had.
  const perDay = d.activity.active_per_day.map((x) => x.n);
  const active = Math.min(2200, Math.max(...perDay) + 90 * (ds.length - 1));
  const [none = 0, to3 = 0, to6 = 0, to10 = 0, to13 = 0, more = 0] = split(active, 6);
  // The new people of each day but the few left out, and how many came back: fewer the later. A day that ends today by the
  // owner's clock has ended already for some of them, who live further east.
  const came_back = new_per_day.map(({ day, guest, email }, i): ComeBack => {
    const ago = ds.length - 1 - i, new_users = Math.max(0, guest + email - (i % 5 === 3 ? 1 : 0));
    const old = (after: BackAfter) => (ago > after ? new_users : ago === after ? Math.floor(new_users / 3) : 0);
    const back = (after: BackAfter, lo: number, hi: number) => Math.round((old(after) * int(lo, hi)) / 100);
    return {
      day, new_users, old_enough_1d: old(1), came_back_1d: back(1, 18, 42), old_enough_3d: old(3), came_back_3d: back(3, 10, 28),
      old_enough_7d: old(7), came_back_7d: back(7, 0, 18),
    };
  });
  // One install for each person active on a day, with one pet on its screen.
  const onScreen = split(perDay.reduce((a, b) => a + b, 0), PETS.length, 6);
  return {
    ...d,
    shop: shopIn(ds.length),
    adventure: gameIn(ds.length),
    people: { ...d.people, new_per_day, clock: { offset_min: 540, from }, new_countries, trials_started, trials },
    activity: { ...d.activity, active_countries: inCountries(active), came_back },
    pets: { ...d.pets, got, in_use: PETS.map((pet, i) => ({ pet, n: onScreen[i] ?? 0 })).filter((p) => p.n > 0) },
    paws: { ...d.paws, held: { "0": none, "1-3": to3, "4-6": to6, "7-10": to10, "11-13": to13, "14+": more } },
  };
}
