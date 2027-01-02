// Calls each app's admin-suggestions function, from server code only. The browser never sees an app's URL or key.
// Per app, from the server's environment (never in code):
//   ADMIN_SUGGESTIONS_URL_<APP>  the app's Supabase project URL (https://<ref>.supabase.co)
//   ADMIN_SUGGESTIONS_KEY_<APP>  the app's own ADMIN_SUGGESTIONS_KEY
// An app with either one missing isn't offered. ADMIN_SUGGESTIONS_FIXTURES=1 (never on Production) answers from the
// contract's fixtures instead, so the page can be walked with no keys at all.
import "server-only";
import {
  type App,
  type ApiError,
  type CheckedList,
  type Request,
  APPS,
  apiError,
  checkedList,
  isReadResponse,
  isReplyResponse,
} from "./contract";
import { fixtureCall } from "./fixtures";

// status: the HTTP status of a bad_answer, an answer that isn't the contract's (200: its shape was wrong).
export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError | "network" | "bad_answer" | "not_configured"; status?: number };

const TIMEOUT_MS = 10_000;

export function fixturesOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ADMIN_SUGGESTIONS_FIXTURES === "1" && env.VERCEL_ENV !== "production";
}

// The apps this server can reach, in a fixed order.
export function configuredApps(env: NodeJS.ProcessEnv = process.env): App[] {
  if (fixturesOn(env)) return ["moodbow"];
  return APPS.filter((app) => {
    const url = env[`ADMIN_SUGGESTIONS_URL_${app.toUpperCase()}`];
    const key = env[`ADMIN_SUGGESTIONS_KEY_${app.toUpperCase()}`];
    return typeof url === "string" && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && typeof key === "string" && key.length >= 32;
  });
}

// One POST to an app's function. Server to server: no Origin, no Sec-Fetch-Site (the function refuses a request
// that carries either, contract v2.2; the sec-fetch-mode that Node's fetch adds is allowed), no cookies, nothing cached.
async function call(app: App, body: Request, env: NodeJS.ProcessEnv, fetchImpl: typeof fetch): Promise<{ status: number; json: unknown } | null> {
  if (fixturesOn(env)) return fixtureCall(body);
  const url = env[`ADMIN_SUGGESTIONS_URL_${app.toUpperCase()}`];
  const key = env[`ADMIN_SUGGESTIONS_KEY_${app.toUpperCase()}`];
  if (!configuredApps(env).includes(app) || !url || !key) return null;
  try {
    const res = await fetchImpl(`${url}/functions/v1/admin-suggestions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": key },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json: unknown = await res.json().catch(() => undefined);
    return { status: res.status, json };
  } catch {
    return { status: 0, json: undefined };
  }
}

function failure<T>(answer: { status: number; json: unknown } | null): Result<T> {
  if (answer === null) return { ok: false, error: "not_configured" };
  if (answer.status === 0) return { ok: false, error: "network" };
  const error = answer.status === 200 ? null : apiError(answer.json);
  return error ? { ok: false, error } : { ok: false, error: "bad_answer", status: answer.status };
}

export type Deps = { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch };

export async function list(app: App, req: Extract<Request, { action: "list" }>, deps: Deps = {}): Promise<Result<CheckedList>> {
  const answer = await call(app, req, deps.env ?? process.env, deps.fetchImpl ?? fetch);
  const value = answer?.status === 200 ? checkedList(answer.json) : null;
  if (value && value.items.every((i) => i.app === app)) return { ok: true, value };
  return failure(answer);
}

export async function markRead(app: App, id: string, deps: Deps = {}): Promise<Result<true>> {
  const answer = await call(app, { action: "read", id }, deps.env ?? process.env, deps.fetchImpl ?? fetch);
  if (answer?.status === 200 && isReadResponse(answer.json)) return { ok: true, value: true };
  return failure(answer);
}

export async function reply(app: App, id: string, body: string, deps: Deps = {}): Promise<Result<string>> {
  const answer = await call(app, { action: "reply", id, body }, deps.env ?? process.env, deps.fetchImpl ?? fetch);
  if (answer?.status === 200 && isReplyResponse(answer.json)) return { ok: true, value: answer.json.replied_at };
  return failure(answer);
}
