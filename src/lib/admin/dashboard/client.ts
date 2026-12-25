// Calls moodbow's admin-dashboard function, from server code only, exactly as ../client.ts calls admin-suggestions:
// the same two environment values, nothing new to set.
//   ADMIN_SUGGESTIONS_URL_MOODBOW  moodbow's Supabase project URL; the function is <url>/functions/v1/admin-dashboard
//   ADMIN_SUGGESTIONS_KEY_MOODBOW  moodbow's ADMIN_SUGGESTIONS_KEY (the function checks the same key)
// ADMIN_SUGGESTIONS_FIXTURES=1 (never on Production) answers from ./fixtures instead, so the page can be walked
// with no keys at all. The browser never sees the URL, the key or the raw answer, only the rendered totals.
import "server-only";
import { configuredApps, fixturesOn } from "../client";
import { type ApiError, type DashRequest, type Dashboard, apiError, isDashboard } from "./contract";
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
