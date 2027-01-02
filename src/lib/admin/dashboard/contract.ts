// The moodbow admin-dashboard function's contract (the app's supabase/functions/admin-dashboard/handler.ts and
// migration 075). One POST, server to server, answers seven sections of totals; nothing per person.
//   Request:  {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "platform"?: "android" | "ios"}, no other key;
//             from <= to, at most 120 days counting both ends. No platform = all platforms (never null).
//   Answer:   200 {people, activity, plus, pets, paws, installs, countries}; else {"error": <code>}.
// The keys with a ? came later, in five migrations: clock, new_countries, trials_started and got first, then trials,
// active_countries, in_use and held, then came_back, then shop, then adventure. Without one the page leaves out what it draws, with no zero in its place;
// the adventure's card says that there is no data yet.

export const PLATFORMS = ["android", "ios"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type DashRequest = { from: string; to: string; platform?: Platform };

// Where a counting day starts: whole minutes east of UTC, and the first full day by that clock. 0 and null = UTC days.
export type Clock = { offset_min: number; from: string | null };
export type People = {
  accounts: { guest: number; email: number };
  new_per_day: { day: string; guest: number; email: number }[];
  onboarded_per_day: { day: string; n: number }[];
  clock?: Clock;
  // Only the accounts made in the range: ISO-2 codes and "not set", biggest first, with no floor.
  new_countries?: { country: string; n: number }[];
  // Free trials started in the range, each person's first.
  trials_started?: number;
  // The same ones by the plan and the store in their row now: each of the two adds up to trials_started.
  trials?: Pick<Plus, "by_plan" | "by_store">;
};
// The people who joined on a day, and how many of them used Moodbow again exactly 1, 3 and 7 of their own days later: made or
// changed a check-in or an entry, or wrote to their pet. old_enough: those whose day that is has ended; came_back counts only
// them. Those who asked to be left out of come-back totals are in none of it, so new_users can be under new_per_day's.
export const BACK_AFTER = [1, 3, 7] as const;
export type BackAfter = (typeof BACK_AFTER)[number];
// The page shows no come-back numbers of a day on which fewer people joined: they would say what one or two of them did.
export const BACK_FLOOR = 5;
export type ComeBack = { day: string; new_users: number } & Record<`old_enough_${BackAfter}d` | `came_back_${BackAfter}d`, number>;
export type Activity = {
  active_per_day: { day: string; n: number }[];
  // The people active in the range, each once however many days, by country as in new_countries.
  active_countries?: { country: string; n: number }[];
  // Weeks start on Monday; the first week is counted whole even when `from` falls mid-week.
  per_week: { week: string; active: number; returning: number }[];
  came_back?: ComeBack[];
};
export type Plus = {
  plus_now: number;
  trialing: number;
  pending_cancel: number;
  // Exact Play / Apple product ids; every web (Stripe) price lands in "other".
  by_plan: { yearly: number; monthly: number; other: number };
  by_store: { play: number; apple: number; stripe: number };
  in_store_grace: number;
  web_past_due: number;
};

export const OWNED_HOW = ["paws", "starter", "legacy"] as const;
export type OwnedHow = (typeof OWNED_HOW)[number];
// The per-pet counters, from the app's pet_daily events (wanted = locked, plus_started = bought, looked_at = preview,
// chose = choose, hidden = hide, shown = show). The page reads them only through this union, so a rename here or in
// the function fails the type check instead of emptying a card.
export const PER_PET_KEYS = ["wanted", "plus_started", "looked_at", "chose", "hidden", "shown"] as const;
export type PerPetKey = (typeof PER_PET_KEYS)[number];
export type PerPet = { pet: string } & Record<PerPetKey, number>;
export const GOT_HOW = ["paws", "starter"] as const;
export type GotHow = (typeof GOT_HOW)[number];
export type Pets = {
  owned: { pet: string; how: OwnedHow; n: number }[];
  // The pets people got in the range. The old-account gift isn't in it.
  got?: { pet: string; how: GotHow; n: number }[];
  // The pet on screen, one for each active install and day: more than one day is the sum of its days.
  in_use?: { pet: string; n: number }[];
  per_pet: PerPet[];
};

// Accounts by how many paws they hold: six groups, or the four of migration 075 until the function sends the six. The
// page draws the ones it gets.
export const BALANCE_BANDS = ["0", "1-3", "4-6", "7-10", "11-13", "14+"] as const;
export const OLD_BALANCE_BANDS = ["0", "1-9", "10-49", "50+"] as const;
export type Paws = {
  per_day: { day: string; earned: number; spent: number; gifted: number }[];
  // Paws from packs, and those a refund took back: only days that had any. Not there before the shop.
  packs?: { day: string; bought: number; refunded: number }[];
  // Only accounts with any ledger row.
  balances: Record<(typeof BALANCE_BANDS)[number], number> | Record<(typeof OLD_BALANCE_BANDS)[number], number>;
  // The people of active_countries, by the paws they had at the end of the range.
  held?: Record<(typeof BALANCE_BANDS)[number], number>;
};

export const FUNNEL_STEPS = ["first_open", "checkin_done", "checkin_skip", "consent_shown", "consent_continue", "account_ok"] as const;
export type Installs = {
  funnel: Record<(typeof FUNNEL_STEPS)[number], number>;
  versions: { platform: Platform; version: string; n: number }[];
};
// ISO-2 codes, plus "not set" and "other" (every country under the floor).
export type Countries = { countries: { country: string; n: number }[]; floor: number };

// Packs of paws sold for money, and what all paws were spent on, in the range. No test buyer is in any of it. What the
// buyer of a pack did stays counted when they delete their account, and they are in neither buyers nor again.
export const SPENT_KINDS = ["pet", "item"] as const;
export type SpentKind = (typeof SPENT_KINDS)[number];
export const SPENT_WHAT = ["wearable", "object", "color", "theme", "unlock"] as const;
export type SpentWhat = (typeof SPENT_WHAT)[number];
export type Shop = {
  // Every pack sold in the range, those refunded later too. usd_cents: our US price on the day of each, summed;
  // outside the USA and Europe the pack's second, lower one. So a sum is about right, not what came in.
  packs: { pack: string; sold: number; usd_cents: number }[];
  // What people paid, in their own currency (micros: a millionth of it), only where the store told us. Never converted.
  // "other": buyers from countries under the floor, without a sum (micros 0), as a rare currency would name the country.
  money: { currency: string; micros: number; n: number }[];
  buyers: number;
  // Those of the buyers who had two packs or more when the range ended.
  again: number;
  // By the day of the refund, so the pack can be from before the range.
  refunded: { n: number; usd_cents: number };
  // opened: how often the shop was opened there, an anonymous counter of installs. bought: packs sold from there.
  places: { place: string; opened: number; bought: number }[];
  // name: the app's own English name of an item, sent by our server; null: it has none. what: worn or an object, a color, a theme,
  // or something unlocked for all pets.
  spent: { kind: SpentKind; id: string; name: string | null; what: SpentWhat | null; paws: number; times: number }[];
  // How many of the spent paws were bought ones. Earned and given paws go first.
  spent_from_packs: number;
  // Paid receipts for a pack that isn't on the server's list: they got no paws, and somebody has to look.
  unknown_packs: number;
  // When Google's refunds were last read to the end; null: never. It lists them for 30 days, so a silent stop has to show.
  refunds_checked_at: string | null;
};

// The pet adventure, always for all platforms. People who asked to be left out are in none of it.
export type Game = {
  // All so far. ever, reached: people, by the highest level they reached. levels, weapons: fights, not people.
  ever: number;
  reached: { from: number; to: number; n: number }[];
  levels: { level: number; won: number; lost: number }[];
  weapons: { weapon: string; n: number }[];
  // In the range, by UTC days, and only the days a phone still has: it keeps 35. used: stamina. player_days: a person on a
  // day they played, so used / player_days is the average. A sitting ends after 30 minutes without a level.
  players: number;
  used: number;
  player_days: number;
  // Sittings by the stamina used in them; to = null: no end.
  sittings: { from: number; to: number | null; n: number }[];
  // empty: sittings in which a pet ran out of stamina. changed: those of them that went on with another pet.
  empty: number;
  changed: number;
  // Taps on Start with too little stamina for the level.
  short: number;
};

export type Dashboard = {
  people: People;
  activity: Activity;
  plus: Plus;
  pets: Pets;
  paws: Paws;
  installs: Installs;
  countries: Countries;
  shop?: Shop;
  adventure?: Game;
};

export const API_ERRORS = ["invalid_value", "unauthorized", "forbidden", "method_not_allowed", "rate_limited", "failed", "not_configured"] as const;
export type ApiError = (typeof API_ERRORS)[number];

export function apiError(json: unknown): ApiError | null {
  const e = isObj(json) ? json.error : undefined;
  return typeof e === "string" && (API_ERRORS as readonly string[]).includes(e) ? (e as ApiError) : null;
}

// --- The answer check: every key the page reads is there with the right type, so a changed function shows
// "couldn't load" instead of a page of zeros. ---

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isDay = (v: unknown): v is string => isStr(v) && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v);
const nums = (o: unknown, keys: readonly string[]) => isObj(o) && keys.every((k) => isNum(o[k]));
// These keys and no other, so two sets of groups can't be mixed.
const onlyNums = (o: unknown, keys: readonly string[]) => nums(o, keys) && Object.keys(o as object).length === keys.length;
const rows = (a: unknown, check: (r: Record<string, unknown>) => boolean) => Array.isArray(a) && a.every((r) => isObj(r) && check(r));
const isClock = (v: unknown) => isObj(v) && isNum(v.offset_min) && (v.from === null || isDay(v.from));
const isPlansAndStores = (v: unknown) => isObj(v) && nums(v.by_plan, ["yearly", "monthly", "other"]) && nums(v.by_store, ["play", "apple", "stripe"]);
const isShop = (v: unknown) =>
  isObj(v) &&
  nums(v, ["buyers", "again", "spent_from_packs", "unknown_packs"]) &&
  nums(v.refunded, ["n", "usd_cents"]) &&
  (v.refunds_checked_at === null || (isStr(v.refunds_checked_at) && !Number.isNaN(Date.parse(v.refunds_checked_at)))) &&
  rows(v.packs, (r) => isStr(r.pack) && nums(r, ["sold", "usd_cents"])) &&
  rows(v.money, (r) => isStr(r.currency) && nums(r, ["micros", "n"])) &&
  rows(v.places, (r) => isStr(r.place) && nums(r, ["opened", "bought"])) &&
  rows(v.spent, (r) => (SPENT_KINDS as readonly unknown[]).includes(r.kind) && isStr(r.id) && (r.name === null || isStr(r.name)) && (r.what === null || (SPENT_WHAT as readonly unknown[]).includes(r.what)) && nums(r, ["paws", "times"]));
const isGame = (v: unknown) =>
  isObj(v) &&
  nums(v, ["ever", "players", "used", "player_days", "empty", "changed", "short"]) &&
  rows(v.reached, (r) => nums(r, ["from", "to", "n"])) &&
  rows(v.levels, (r) => nums(r, ["level", "won", "lost"])) &&
  rows(v.weapons, (r) => isStr(r.weapon) && isNum(r.n)) &&
  rows(v.sittings, (r) => nums(r, ["from", "n"]) && (r.to === null || isNum(r.to)));
const BACK_KEYS = ["new_users", ...BACK_AFTER.flatMap((n) => [`old_enough_${n}d`, `came_back_${n}d`])];

export function isDashboard(v: unknown): v is Dashboard {
  if (!isObj(v)) return false;
  const { people, activity, plus, pets, paws, installs, countries } = v;
  return (
    isObj(people) &&
    nums(people.accounts, ["guest", "email"]) &&
    rows(people.new_per_day, (r) => isDay(r.day) && isNum(r.guest) && isNum(r.email)) &&
    rows(people.onboarded_per_day, (r) => isDay(r.day) && isNum(r.n)) &&
    (people.clock === undefined || isClock(people.clock)) &&
    (people.new_countries === undefined || rows(people.new_countries, (r) => isStr(r.country) && isNum(r.n))) &&
    (people.trials_started === undefined || isNum(people.trials_started)) &&
    (people.trials === undefined || isPlansAndStores(people.trials)) &&
    isObj(activity) &&
    rows(activity.active_per_day, (r) => isDay(r.day) && isNum(r.n)) &&
    rows(activity.per_week, (r) => isDay(r.week) && isNum(r.active) && isNum(r.returning)) &&
    (activity.active_countries === undefined || rows(activity.active_countries, (r) => isStr(r.country) && isNum(r.n))) &&
    (activity.came_back === undefined || rows(activity.came_back, (r) => isDay(r.day) && nums(r, BACK_KEYS))) &&
    nums(plus, ["plus_now", "trialing", "pending_cancel", "in_store_grace", "web_past_due"]) &&
    isPlansAndStores(plus) &&
    isObj(pets) &&
    rows(pets.owned, (r) => isStr(r.pet) && (OWNED_HOW as readonly unknown[]).includes(r.how) && isNum(r.n)) &&
    (pets.got === undefined || rows(pets.got, (r) => isStr(r.pet) && (GOT_HOW as readonly unknown[]).includes(r.how) && isNum(r.n))) &&
    (pets.in_use === undefined || rows(pets.in_use, (r) => isStr(r.pet) && isNum(r.n))) &&
    rows(pets.per_pet, (r) => isStr(r.pet) && PER_PET_KEYS.every((k) => isNum(r[k]))) &&
    isObj(paws) &&
    rows(paws.per_day, (r) => isDay(r.day) && isNum(r.earned) && isNum(r.spent) && isNum(r.gifted)) &&
    (paws.packs === undefined || rows(paws.packs, (r) => isDay(r.day) && isNum(r.bought) && isNum(r.refunded))) &&
    (onlyNums(paws.balances, BALANCE_BANDS) || onlyNums(paws.balances, OLD_BALANCE_BANDS)) &&
    (paws.held === undefined || onlyNums(paws.held, BALANCE_BANDS)) &&
    isObj(installs) &&
    nums(installs.funnel, FUNNEL_STEPS) &&
    rows(installs.versions, (r) => (PLATFORMS as readonly unknown[]).includes(r.platform) && isStr(r.version) && isNum(r.n)) &&
    isObj(countries) &&
    rows(countries.countries, (r) => isStr(r.country) && isNum(r.n)) &&
    isNum(countries.floor) &&
    (v.shop === undefined || isShop(v.shop)) &&
    (v.adventure === undefined || isGame(v.adventure))
  );
}

// --- The page's filters -> a request. ---

export const RANGES = [1, "yesterday", 3, 7, 30, 90] as const;
export type Range = { from: string; to: string; days: (typeof RANGES)[number] };

// The clock's minutes east of UTC. One the database wouldn't take (not whole, or outside -720..840) is 0, as it is there.
export function offsetOf(clock: Clock | undefined): number {
  const min = clock?.offset_min ?? 0;
  return Number.isInteger(min) && min >= -720 && min <= 840 ? min : 0;
}

// In RANGES: N days ending today, counting both ends (1 = today alone), or yesterday, the whole day before today; anything
// else is 30. Today is the counting day of `now`: a day starts `offset` minutes before midnight UTC.
export function rangeOf(days: string | undefined, now: Date = new Date(), offset = 0): Range {
  const n = RANGES.find((r) => String(r) === days) ?? 30;
  const iso = (ago: number) => new Date(now.getTime() + offset * 60_000 - ago * 86_400_000).toISOString().slice(0, 10);
  return n === "yesterday" ? { from: iso(1), to: iso(1), days: n } : { from: iso(n - 1), to: iso(0), days: n };
}

export function platformOf(p: string | undefined): Platform | null {
  return p === "android" || p === "ios" ? p : null;
}

// The body exactly: platform left out for all platforms.
export function dashRequest(r: Range, platform: Platform | null): DashRequest {
  return platform ? { from: r.from, to: r.to, platform } : { from: r.from, to: r.to };
}
