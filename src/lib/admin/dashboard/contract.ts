// The moodbow admin-dashboard function's contract (the app's supabase/functions/admin-dashboard/handler.ts and
// migration 075). One POST, server to server, answers seven sections of totals; nothing per person.
//   Request:  {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "platform"?: "android" | "ios"}, no other key;
//             from <= to, at most 120 days counting both ends. No platform = all platforms (never null).
//   Answer:   200 {people, activity, plus, pets, paws, installs, countries}; else {"error": <code>}.

export const PLATFORMS = ["android", "ios"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type DashRequest = { from: string; to: string; platform?: Platform };

export type People = {
  accounts: { guest: number; email: number };
  new_per_day: { day: string; guest: number; email: number }[];
  onboarded_per_day: { day: string; n: number }[];
};
export type Activity = {
  active_per_day: { day: string; n: number }[];
  // Weeks start on Monday; the first week is counted whole even when `from` falls mid-week.
  per_week: { week: string; active: number; returning: number }[];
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
export type Pets = {
  owned: { pet: string; how: OwnedHow; n: number }[];
  per_pet: PerPet[];
};

// Accounts by how many paws they hold: six groups, or the four of migration 075 until the function sends the six. The
// page draws the ones it gets.
export const BALANCE_BANDS = ["0", "1-3", "4-6", "7-10", "11-13", "14+"] as const;
export const OLD_BALANCE_BANDS = ["0", "1-9", "10-49", "50+"] as const;
export type Paws = {
  per_day: { day: string; earned: number; spent: number; gifted: number }[];
  // Only accounts with any ledger row.
  balances: Record<(typeof BALANCE_BANDS)[number], number> | Record<(typeof OLD_BALANCE_BANDS)[number], number>;
};

export const FUNNEL_STEPS = ["first_open", "checkin_done", "checkin_skip", "consent_shown", "consent_continue", "account_ok"] as const;
export type Installs = {
  funnel: Record<(typeof FUNNEL_STEPS)[number], number>;
  versions: { platform: Platform; version: string; n: number }[];
};
// ISO-2 codes, plus "not set" and "other" (every country under the floor).
export type Countries = { countries: { country: string; n: number }[]; floor: number };

export type Dashboard = {
  people: People;
  activity: Activity;
  plus: Plus;
  pets: Pets;
  paws: Paws;
  installs: Installs;
  countries: Countries;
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

export function isDashboard(v: unknown): v is Dashboard {
  if (!isObj(v)) return false;
  const { people, activity, plus, pets, paws, installs, countries } = v;
  return (
    isObj(people) &&
    nums(people.accounts, ["guest", "email"]) &&
    rows(people.new_per_day, (r) => isDay(r.day) && isNum(r.guest) && isNum(r.email)) &&
    rows(people.onboarded_per_day, (r) => isDay(r.day) && isNum(r.n)) &&
    isObj(activity) &&
    rows(activity.active_per_day, (r) => isDay(r.day) && isNum(r.n)) &&
    rows(activity.per_week, (r) => isDay(r.week) && isNum(r.active) && isNum(r.returning)) &&
    nums(plus, ["plus_now", "trialing", "pending_cancel", "in_store_grace", "web_past_due"]) &&
    isObj(plus) &&
    nums(plus.by_plan, ["yearly", "monthly", "other"]) &&
    nums(plus.by_store, ["play", "apple", "stripe"]) &&
    isObj(pets) &&
    rows(pets.owned, (r) => isStr(r.pet) && (OWNED_HOW as readonly unknown[]).includes(r.how) && isNum(r.n)) &&
    rows(pets.per_pet, (r) => isStr(r.pet) && PER_PET_KEYS.every((k) => isNum(r[k]))) &&
    isObj(paws) &&
    rows(paws.per_day, (r) => isDay(r.day) && isNum(r.earned) && isNum(r.spent) && isNum(r.gifted)) &&
    (onlyNums(paws.balances, BALANCE_BANDS) || onlyNums(paws.balances, OLD_BALANCE_BANDS)) &&
    isObj(installs) &&
    nums(installs.funnel, FUNNEL_STEPS) &&
    rows(installs.versions, (r) => (PLATFORMS as readonly unknown[]).includes(r.platform) && isStr(r.version) && isNum(r.n)) &&
    isObj(countries) &&
    rows(countries.countries, (r) => isStr(r.country) && isNum(r.n)) &&
    isNum(countries.floor)
  );
}

// --- The page's filters -> a request. ---

export const RANGES = [1, "yesterday", 3, 7, 30, 90] as const;
export type Range = { from: string; to: string; days: (typeof RANGES)[number] };

// In RANGES: N days ending today (UTC), counting both ends (1 = today alone), or yesterday, the whole UTC day before
// today; anything else is 30.
export function rangeOf(days: string | undefined, now: Date = new Date()): Range {
  const n = RANGES.find((r) => String(r) === days) ?? 30;
  const iso = (ago: number) => new Date(now.getTime() - ago * 86_400_000).toISOString().slice(0, 10);
  return n === "yesterday" ? { from: iso(1), to: iso(1), days: n } : { from: iso(n - 1), to: iso(0), days: n };
}

export function platformOf(p: string | undefined): Platform | null {
  return p === "android" || p === "ios" ? p : null;
}

// The body exactly: platform left out for all platforms.
export function dashRequest(r: Range, platform: Platform | null): DashRequest {
  return platform ? { from: r.from, to: r.to, platform } : { from: r.from, to: r.to };
}
