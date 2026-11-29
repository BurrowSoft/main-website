// The contract's fixture items as a stand-in app (ADMIN_SUGGESTIONS_FIXTURES=1, never on Production): list, read and
// reply behave as the contract's rules say, in this server's memory only, so the page can be walked with no keys.
import contract from "../../../contracts/admin-suggestions.json";
import { type Item, type Request, REPLY_MAX, isStatus, isTime, isUuid } from "./contract";

let items: Item[] = structuredClone(contract.fixtures.items) as Item[];

export function resetFixtures() {
  items = structuredClone(contract.fixtures.items) as Item[];
}

const ordered = () => [...items].sort((a, b) => (a.created_at === b.created_at ? (a.id < b.id ? 1 : -1) : a.created_at < b.created_at ? 1 : -1));
const now = () => new Date().toISOString().replace(/\.(\d{3})Z$/, ".$1000Z");
const bad = { status: 400, json: { error: "invalid_value" } };

const FIELDS: Record<string, readonly string[]> = {
  list: ["action", "status", "before", "before_id", "limit"],
  read: ["action", "id"],
  reply: ["action", "id", "body"],
};

export function fixtureCall(req: Request): { status: number; json: unknown } {
  // An unknown action or an unknown field is invalid_value, as the contract says.
  const allowed = FIELDS[(req as { action?: unknown }).action as string];
  if (!allowed || !Object.keys(req).every((k) => allowed.includes(k))) return bad;
  if (req.action === "list") {
    const { status, before, before_id, limit = 20 } = req;
    if ((status !== undefined && !isStatus(status)) || (before !== undefined && !isTime(before)) || (before_id !== undefined && (!isUuid(before_id) || before === undefined))) return bad;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) return bad;
    const after = (i: Item) => before === undefined || i.created_at < before || (before_id !== undefined && i.created_at === before && i.id < before_id);
    const all = ordered().filter((i) => (status === undefined || i.status === status) && after(i));
    const page = all.slice(0, limit);
    const last = page[page.length - 1];
    return { status: 200, json: all.length > limit && last ? { items: page, next: last.created_at, next_id: last.id } : { items: page } };
  }
  if (!isUuid(req.id)) return bad;
  const item = items.find((i) => i.id === req.id);
  if (req.action === "reply" && (typeof req.body !== "string" || req.body.length < 1 || req.body.length > REPLY_MAX || !/\S/.test(req.body))) return bad;
  if (!item) return { status: 404, json: { error: "not_found" } };
  if (req.action === "read") {
    if (item.status === "unread") item.status = "read";
    return { status: 200, json: { ok: true } };
  }
  item.status = "replied";
  item.reply_body = req.body;
  item.replied_at = now();
  return { status: 200, json: { ok: true, replied_at: item.replied_at } };
}
