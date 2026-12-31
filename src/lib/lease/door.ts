import "server-only";
// The lease page's password, the lessor's side and the last agreement, all only in the server's settings, and the limit on wrong tries.
import { createHash, timingSafeEqual } from "node:crypto";
import { checkLease, type LeaseForm, type LeasePresets, PRESET_KEYS } from "./form";

const WINDOW = 15 * 60_000, PER_VISITOR = 5, PER_SERVER = 30;
// In this server's memory: Vercel may run several and starts new ones, so it slows guessing down and doesn't rule it out.
const wrong = new Map<string, { n: number; since: number }>();
const count = (key: string, now: number) => {
  const w = wrong.get(key);
  return w && now - w.since < WINDOW ? w.n : 0;
};
export const resetTries = () => wrong.clear();

const hash = (s: string) => createHash("sha256").update(s).digest();

export function openDoor(given: unknown, visitor: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()): "ok" | "off" | "wrong" | "wait" {
  const password = env.LEASE_PASSWORD;
  if (!password || !presets(env)) return "off";
  if (count(visitor, now) >= PER_VISITOR || count("*", now) >= PER_SERVER) return "wait";
  if (typeof given === "string" && timingSafeEqual(hash(given), hash(password))) return "ok";
  for (const [k, w] of wrong) if (now - w.since >= WINDOW) wrong.delete(k);
  for (const key of [visitor, "*"]) {
    const w = wrong.get(key);
    if (w) w.n++;
    else wrong.set(key, { n: 1, since: now });
  }
  return "wrong";
}

/** The last agreement (LEASE_LAST), for "Use last contract's information". null: not set, or not a whole one. */
export function lastLease(env: NodeJS.ProcessEnv = process.env): LeaseForm | null {
  try {
    const checked = checkLease(JSON.parse(env.LEASE_LAST ?? ""));
    return "form" in checked ? checked.form : null;
  } catch {
    return null;
  }
}

export function presets(env: NodeJS.ProcessEnv = process.env): LeasePresets | null {
  try {
    const p = JSON.parse(env.LEASE_PRESETS ?? "") as Record<string, unknown>;
    if (PRESET_KEYS.some((k) => typeof p[k] !== "string" || !p[k])) return null;
    return Object.fromEntries(PRESET_KEYS.map((k) => [k, p[k]])) as LeasePresets;
  } catch {
    return null;
  }
}
