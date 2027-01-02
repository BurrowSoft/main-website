// The admin-suggestions API (contracts/admin-suggestions.json, a byte-equal copy of the apps' contract): the
// types, and checks of what an app's function answers, so a malformed or unexpected answer is an error here and
// never reaches the page. Plain TypeScript, no schema library.

export const APPS = ["moodbow", "piggybow"] as const;
export type App = (typeof APPS)[number];
export const STATUSES = ["unread", "read", "replied"] as const;
export type Status = (typeof STATUSES)[number];
const LANGS = ["en", "de", "es", "fr", "it", "pt", "th", "vi", "id", "pl", "tr"] as const;

export type Item = {
  id: string;
  app: App;
  created_at: string;
  user_short: string;
  lang: (typeof LANGS)[number];
  body: string;
  status: Status;
  crisis_flag: boolean;
  reply_body?: string;
  replied_at?: string;
};
export type ListRequest = { action: "list"; status?: Status; before?: string; before_id?: string; limit?: number };
export type ReadRequest = { action: "read"; id: string };
export type ReplyRequest = { action: "reply"; id: string; body: string };
export type Request = ListRequest | ReadRequest | ReplyRequest;
export type ListResponse = { items: Item[]; next?: string; next_id?: string };
// A list with the items that pass the check, and how many didn't.
export type CheckedList = ListResponse & { skipped: number };
// not_configured (v2.3, 503): the app's own key is missing or short on its side; the inbox says that app didn't answer.
export type ApiError = "forbidden" | "not_configured" | "unauthorized" | "rate_limited" | "invalid_value" | "not_found" | "method_not_allowed" | "failed";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const TIME = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}Z$/;
export const REPLY_MAX = 2000;
const ERRORS: readonly ApiError[] = ["forbidden", "not_configured", "unauthorized", "rate_limited", "invalid_value", "not_found", "method_not_allowed", "failed"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const only = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));
const isTime = (v: unknown): v is string => typeof v === "string" && TIME.test(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function isApp(v: unknown): v is App {
  return typeof v === "string" && (APPS as readonly string[]).includes(v);
}
export function isStatus(v: unknown): v is Status {
  return typeof v === "string" && (STATUSES as readonly string[]).includes(v);
}

// A text's length in characters, as the apps' databases and JSON Schema count it (an emoji is 1, not 2).
const chars = (s: string) => [...s].length;

// One item, exactly as the contract's schema says (no unknown fields; reply_body and replied_at only on replied).
export function isItem(v: unknown): v is Item {
  if (!isObject(v)) return false;
  if (!only(v, ["id", "app", "created_at", "user_short", "lang", "body", "status", "crisis_flag", "reply_body", "replied_at"])) return false;
  if (!isUuid(v.id) || !isApp(v.app) || !isTime(v.created_at)) return false;
  if (typeof v.user_short !== "string" || !/^[0-9a-f]{8}$/.test(v.user_short)) return false;
  if (typeof v.lang !== "string" || !(LANGS as readonly string[]).includes(v.lang)) return false;
  if (typeof v.body !== "string" || chars(v.body) < 1 || chars(v.body) > 1000) return false;
  if (!isStatus(v.status) || typeof v.crisis_flag !== "boolean") return false;
  if (v.status === "replied") {
    return typeof v.reply_body === "string" && chars(v.reply_body) >= 1 && chars(v.reply_body) <= REPLY_MAX && isTime(v.replied_at);
  }
  return v.reply_body === undefined && v.replied_at === undefined;
}

// A list answer: null when the answer itself is wrong. One item that fails the check is left out and counted, so it
// never hides the others.
export function checkedList(v: unknown): CheckedList | null {
  if (!isObject(v) || !only(v, ["items", "next", "next_id"])) return null;
  if (!Array.isArray(v.items) || v.items.length > 50) return null;
  const items = v.items.filter(isItem);
  const skipped = v.items.length - items.length;
  if (v.next === undefined && v.next_id === undefined) return { items, skipped };
  return isTime(v.next) && isUuid(v.next_id) ? { items, skipped, next: v.next, next_id: v.next_id } : null;
}
export const isListResponse = (v: unknown): v is ListResponse => checkedList(v)?.skipped === 0;
export const isReadResponse = (v: unknown): v is { ok: true } => isObject(v) && only(v, ["ok"]) && v.ok === true;
export const isReplyResponse = (v: unknown): v is { ok: true; replied_at: string } =>
  isObject(v) && only(v, ["ok", "replied_at"]) && v.ok === true && isTime(v.replied_at);
export function apiError(v: unknown): ApiError | null {
  return isObject(v) && only(v, ["error"]) && typeof v.error === "string" && (ERRORS as readonly string[]).includes(v.error) ? (v.error as ApiError) : null;
}

// What we send: checked before it leaves, so a bad id or cursor from a URL never reaches an app.
export function listRequest(opts: { status?: unknown; before?: unknown; before_id?: unknown; limit?: number }): ListRequest {
  const req: ListRequest = { action: "list" };
  if (isStatus(opts.status)) req.status = opts.status;
  if (isTime(opts.before)) {
    req.before = opts.before;
    if (isUuid(opts.before_id)) req.before_id = opts.before_id;
  }
  if (opts.limit !== undefined) req.limit = Math.min(50, Math.max(1, Math.trunc(opts.limit)));
  return req;
}
export function replyBodyOk(body: unknown): body is string {
  return typeof body === "string" && body.length >= 1 && body.length <= REPLY_MAX && /\S/.test(body);
}
export { isUuid, isTime };
