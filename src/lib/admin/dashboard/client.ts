// Calls moodbow's admin-dashboard function, from server code only, exactly as ../client.ts calls admin-suggestions:
// the same two environment values, nothing new to set.
//   ADMIN_SUGGESTIONS_URL_MOODBOW  moodbow's Supabase project URL; the function is <url>/functions/v1/admin-dashboard
//   ADMIN_SUGGESTIONS_KEY_MOODBOW  moodbow's ADMIN_SUGGESTIONS_KEY (the function checks the same key)
// ADMIN_SUGGESTIONS_FIXTURES=1 (never on Production) answers from ./fixtures instead, so the page can be walked
// with no keys at all. The browser never sees the URL, the key or the raw answer, only the rendered totals.
import "server-only";
import { configuredApps, fixturesOn } from "../client";
import { type ApiError, type DashRequest, type Dashboard, type Platform, type Range, apiError, dashRequest, isDashboard, offsetOf, rangeOf } from "./contract";
import { dashboardFixture } from "./fixtures";

export type DashResult =
  | { ok: true; value: Dashboard; fixtures: boolean }
  | { ok: false; error: ApiError | "network" | "bad_answer" | "not_configured" };

export type Deps = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch };

const TIMEOUT_MS = 15_000;

// Server to server: no Origin, no Sec-Fetch-Site (the function answers 403 to either), no cookies, nothing cached.
export async function loadDashboard(req: DashRequest, deps: Deps = {}): Promise<DashResult> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  if (fixturesOn(env)) return { ok: true, value: dashboardFixture(req), fixtures: true };
  if (!configuredApps(env).includes("moodbow")) return { ok: false, error: "not_configured" };
  const url = env.ADMIN_SUGGESTIONS_URL_MOODBOW as string;
  const key = env.ADMIN_SUGGESTIONS_KEY_MOODBOW as string;
  let status: number;
  let json: unknown;
  try {
    const res = await fetchImpl(`${url}/functions/v1/admin-dashboard`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": key },
      body: JSON.stringify(req),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    json = await res.json().catch(() => undefined);
  } catch {
    return { ok: false, error: "network" };
  }
  if (status === 200) return isDashboard(json) ? { ok: true, value: json, fixtures: false } : { ok: false, error: "bad_answer" };
  return { ok: false, error: apiError(json) ?? "bad_answer" };
}

// The last answer's clock, in minutes east of UTC, so the next view asks for the right days at once. Only in this server's
// memory: a new one starts at 0, and so does a test that sets it back.
export const remembered = { offset: 0 };

// The answer for the days picked, and which days they are. Only the database knows when a day starts, so when an answer
// says that today is another day than the one asked for, it's asked once more, and drawn whatever it says then. If that
// second one fails, so does the load: the first answer's "today" is the wrong day.
export async function loadRange(days: string | undefined, platform: Platform | null, deps: Deps = {}): Promise<{ range: Range; result: DashResult }> {
  const now = new Date();
  const ask = async (range: Range) => {
    const result = await loadDashboard(dashRequest(range, platform), deps);
    if (result.ok) remembered.offset = offsetOf(result.value.people.clock);
    return { range, result };
  };
  const first = await ask(rangeOf(days, now, remembered.offset));
  if (!first.result.ok) return first;
  const range = rangeOf(days, now, offsetOf(first.result.value.people.clock));
  // The same last day is the same request, and its answer is here already.
  return range.to === first.range.to ? first : ask(range);
}
