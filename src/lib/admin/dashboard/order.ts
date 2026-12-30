// One pack by Google's order number, for a refund asked for by email. The answer has the pack, when, used or not and refunded or
// not, and nothing about the person. The same function and key as the page's totals (client.ts), with another body:
//   Request: {"order": "GPA.1234-5678-9012-34567"}
//   Answer:  200 {"order": null | {pack, bought_at, used, refunded_at}}; else {"error": <code>}
// The number goes in a body only, never in an address, and into no log.
import "server-only";
import { configuredApps, fixturesOn } from "../client";
import type { Deps } from "./client";

export type Order = { pack: string; bought_at: string; used: boolean; refunded_at: string | null };
export type OrderResult = { ok: true; order: Order | null } | { ok: false };

// Google's number, copied with or without spaces around it, or null.
export function orderNumber(x: unknown): string | null {
  const s = typeof x === "string" ? x.trim().toUpperCase() : "";
  return /^GPA\.[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{5}$/.test(s) ? s : null;
}

const isTime = (x: unknown): x is string => typeof x === "string" && !Number.isNaN(Date.parse(x));
function isOrder(x: unknown): x is Order {
  const o = x as Order | null;
  return typeof o === "object" && o !== null && typeof o.pack === "string" && isTime(o.bought_at) && typeof o.used === "boolean" && (o.refunded_at === null || isTime(o.refunded_at));
}

// Made up, by the last digit: 0 not found, 1 used, 2 refunded, any other not used.
function fixture(order: string): Order | null {
  const last = order.slice(-1);
  return last === "0" ? null : { pack: "paws_25", bought_at: "2026-12-28T10:20:00Z", used: last === "1", refunded_at: last === "2" ? "2026-12-29T08:00:00Z" : null };
}

export async function findOrder(order: string, deps: Deps = {}): Promise<OrderResult> {
  const env = deps.env ?? process.env;
  if (fixturesOn(env)) return { ok: true, order: fixture(order) };
  if (!configuredApps(env).includes("moodbow")) return { ok: false };
  try {
    const res = await (deps.fetchImpl ?? fetch)(`${env.ADMIN_SUGGESTIONS_URL_MOODBOW}/functions/v1/admin-dashboard`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": env.ADMIN_SUGGESTIONS_KEY_MOODBOW as string },
      body: JSON.stringify({ order }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as { order?: unknown } | null;
    if (res.status !== 200 || (json?.order !== null && !isOrder(json?.order))) return { ok: false };
    // Only the four parts, whatever else might come.
    const o = json.order;
    return { ok: true, order: o && { pack: o.pack, bought_at: o.bought_at, used: o.used, refunded_at: o.refunded_at } };
  } catch {
    return { ok: false };
  }
}
