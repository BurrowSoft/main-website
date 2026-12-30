// What is typed into the lease form, checked the same way in the browser and on the server.
export type Person = { name: string; passport: string; nationality: string };
export type LeaseForm = {
  start: string;
  end: string;
  lessee: Person;
  others: Person[];
  /** null: no deposit is asked for. */
  deposit: number | null;
  upfront: number;
  per: "month" | "day";
  rent: number;
  /** Days the rent may be late, and what each day after them costs. */
  grace: number;
  fine: number;
  /** null: nobody signs as a witness. */
  witness: string | null;
};
/** The lessor's side: only on the server (LEASE_PRESETS), sent to the page after the password. */
export type LeasePresets = {
  lessorEn: string; lessorTh: string; lessorId: string;
  bankEn: string; bankTh: string; branchEn: string; branchTh: string; account: string;
  addressEn: string; addressTh: string; witness: string;
};
export const PRESET_KEYS = [
  "lessorEn", "lessorTh", "lessorId", "bankEn", "bankTh", "branchEn", "branchTh", "account", "addressEn", "addressTh", "witness",
] as const satisfies readonly (keyof LeasePresets)[];

export const MAX_OTHERS = 10;
const MAX_BAHT = 100_000_000;
// Only letters the PDF's fonts have.
const TEXT = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Thai}\p{M}0-9 .,'’()/-]{1,100}$/u;

const isDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^20\d\d-\d\d-\d\d$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v;
};
const text = (v: unknown) => (typeof v === "string" ? v.normalize("NFC").replace(/\s+/g, " ").trim() : "");

export function checkLease(raw: unknown): { form: LeaseForm } | { error: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!isDay(r.start)) return { error: "Enter the start date." };
  if (!isDay(r.end)) return { error: "Enter the end date." };
  if (r.end < r.start) return { error: "The end date is before the start date." };
  if (!Array.isArray(r.others) || r.others.length > MAX_OTHERS) return { error: `At most ${MAX_OTHERS} people under the lessee.` };
  const people: Person[] = [];
  for (const [i, p] of [r.lessee, ...r.others].entries()) {
    const who = i === 0 ? "the lessee" : `person ${i}`;
    const one = (p ?? {}) as Record<string, unknown>;
    const person = { name: text(one.name), passport: text(one.passport), nationality: text(one.nationality) };
    if (!person.name) return { error: `Enter the name of ${who}.` };
    if (!person.passport) return { error: `Enter the passport number of ${who}.` };
    if (!TEXT.test(person.name) || !TEXT.test(person.passport)) return { error: `The name or passport number of ${who} has a character the PDF can't show, or is too long.` };
    if (!/^[A-Z]{2}$/.test(person.nationality)) return { error: `Choose the nationality of ${who}.` };
    people.push(person);
  }
  for (const [key, label] of [["deposit", "deposit"], ["upfront", "upfront payment"], ["rent", "rent"], ["fine", "fine per day"]] as const) {
    const n = r[key];
    if (key === "deposit" && n === null) continue;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_BAHT) return { error: `Enter the ${label} in whole baht.` };
  }
  if (typeof r.grace !== "number" || !Number.isInteger(r.grace) || r.grace < 1 || r.grace > 90) return { error: "Enter the grace period: 1 to 90 days." };
  if (r.per !== "month" && r.per !== "day") return { error: "Choose monthly or daily." };
  const witness = r.witness === null ? null : text(r.witness);
  if (witness === "") return { error: "Enter the name of the witness." };
  if (witness && !TEXT.test(witness)) return { error: "The name of the witness has a character the PDF can't show, or is too long." };
  return {
    form: {
      start: r.start, end: r.end, lessee: people[0]!, others: people.slice(1),
      deposit: r.deposit as number | null, upfront: r.upfront as number, per: r.per, rent: r.rent as number, grace: r.grace, fine: r.fine as number, witness,
    },
  };
}
