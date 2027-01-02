// The client against the contract's own fixture exchanges, and the contract file pinned byte for byte.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import contract from "../../../contracts/admin-suggestions.json";
import { configuredApps, fixturesOn, list, markRead, reply } from "./client";
import { type Item, isItem, isListResponse, listRequest } from "./contract";

// The apps' file, byte for byte (each app keeps the same contracts/admin-suggestions.json, contract v2.3).
const CONTRACT_SHA256 = "8c638f4cd26eb103fd253bf5eed890583e6db0bd66d662936ddfa4ab2eee7b6d";
const KEY = "k".repeat(40);
const ENV = { ADMIN_SUGGESTIONS_URL_MOODBOW: "https://example-ref.supabase.co", ADMIN_SUGGESTIONS_KEY_MOODBOW: KEY, VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv;

type Exchange = { name: string; request: { headers: Record<string, string>; body: Record<string, unknown> }; response: { status: number; body: Record<string, unknown> } };
const exchanges = contract.fixtures.exchanges as unknown as Exchange[];
const items = contract.fixtures.items as Item[];
const resolve = (body: Record<string, unknown>) =>
  Array.isArray(body.items) ? { ...body, items: (body.items as string[]).map((ref) => items[Number(ref.split("/")[1])]) } : body;
const byName = (start: string) => exchanges.find((e) => e.name.startsWith(start))!;

// A fake function that answers one exchange, recording what the client sent.
function fakeFetch(ex: Exchange) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(resolve(ex.response.body)), { status: ex.response.status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("the contract file", () => {
  it("is byte-equal to the apps' contract v2.3", () => {
    expect(createHash("sha256").update(readFileSync("contracts/admin-suggestions.json")).digest("hex")).toBe(CONTRACT_SHA256);
  });
  it("every fixture item passes the item check, and every 200 list answer the list check", () => {
    for (const item of items) expect(isItem(item), item.id).toBe(true);
    for (const ex of exchanges.filter((e) => e.response.status === 200 && "items" in e.response.body)) expect(isListResponse(resolve(ex.response.body)), ex.name).toBe(true);
  });
});

describe("the client, server to server", () => {
  it("sends the key and nothing a browser would: no Origin, no Sec-Fetch-*, no cookies; POST to the function", async () => {
    const { impl, calls } = fakeFetch(byName("list, the newest two"));
    await list("moodbow", listRequest({ limit: 2 }), { env: ENV, fetchImpl: impl });
    const { url, init } = calls[0]!;
    expect(url).toBe("https://example-ref.supabase.co/functions/v1/admin-suggestions");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("x-admin-key")).toBe(KEY);
    expect([...headers.keys()].filter((k) => k === "origin" || k.startsWith("sec-fetch") || k === "cookie")).toEqual([]);
  });

  it("pages with the cursor exactly as returned: the tie at a page edge is neither skipped nor repeated", async () => {
    const seen: string[] = [];
    let cursor: { before?: string; before_id?: string } = {};
    for (const start of ["list, the newest two", "list, the page after", "list, the last page"]) {
      const ex = byName(start);
      const { impl, calls } = fakeFetch(ex);
      const res = await list("moodbow", listRequest({ limit: 2, ...cursor }), { env: ENV, fetchImpl: impl });
      expect(JSON.parse(String(calls[0]!.init.body))).toEqual(ex.request.body);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      seen.push(...res.value.items.map((i) => i.id));
      cursor = res.value.next ? { before: res.value.next, before_id: res.value.next_id } : {};
    }
    expect(seen).toEqual(items.map((i) => i.id));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("read and reply answer as the contract says", async () => {
    const r = byName("read");
    expect(await markRead("moodbow", String(r.request.body.id), { env: ENV, fetchImpl: fakeFetch(r).impl })).toEqual({ ok: true, value: true });
    const p = byName("reply");
    expect(await reply("moodbow", String(p.request.body.id), String(p.request.body.body), { env: ENV, fetchImpl: fakeFetch(p).impl })).toEqual({ ok: true, value: "2026-11-29T12:00:00.318442Z" });
  });

  it("errors come back as the contract's codes", async () => {
    for (const [start, error] of [["a browser request", "forbidden"], ["a wrong key", "unauthorized"], ["an unknown action", "invalid_value"], ["an unknown id", "not_found"], ["the function's key configured shorter", "not_configured"], ["a bad key from that limited address", "rate_limited"]] as const) {
      const ex = byName(start);
      expect(await markRead("moodbow", "5a000000-0000-4000-8000-000000000001", { env: ENV, fetchImpl: fakeFetch(ex).impl }), start).toEqual({ ok: false, error });
    }
  });

  it("a correct key is never rate-limited (v2.3, key first): the limited address's good request is an ordinary answer", async () => {
    const ex = byName("a correct key from an address that is limited");
    expect(ex.response.status).toBe(200);
    expect(await markRead("moodbow", String(ex.request.body.id), { env: ENV, fetchImpl: fakeFetch(ex).impl })).toEqual({ ok: true, value: true });
  });

  it("counts a text as the apps' databases do, in characters: 1,000 emoji are 1,000", () => {
    expect(isItem({ ...items[0], body: "\u{1F43B}".repeat(1000) })).toBe(true);
    expect(isItem({ ...items[0], body: "\u{1F43B}".repeat(1001) })).toBe(false);
  });

  it("an item that breaks the schema is left out and counted; an answer that does, or names another app, is refused", async () => {
    const bad = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
    expect(await list("moodbow", listRequest({}), { env: ENV, fetchImpl: bad({ items: [items[0], { ...items[1], extra: 1 }, null, items[2]] }) })).toEqual({ ok: true, value: { items: [items[0], items[2]], skipped: 2 } });
    expect((await list("moodbow", listRequest({}), { env: ENV, fetchImpl: bad({ items: [{ ...items[0], app: "piggybow" }] }) })).ok).toBe(false);
    expect((await list("moodbow", listRequest({}), { env: ENV, fetchImpl: bad("<html>") })).ok).toBe(false);
    expect((await list("moodbow", listRequest({}), { env: ENV, fetchImpl: bad({ items: [], extra: 1 }) })).ok).toBe(false);
  });

  it("a cursor or status from the URL is checked before it's sent", () => {
    expect(listRequest({ status: "everything", before: "2026-11-28T18:40:00Z", before_id: "x" })).toEqual({ action: "list" });
    expect(listRequest({ before_id: "5a000000-0000-4000-8000-000000000006" })).toEqual({ action: "list" });
  });

  it("an app is offered only with both its URL and a key of 32+ characters; fixtures never on Production", () => {
    expect(configuredApps(ENV)).toEqual(["moodbow"]);
    expect(configuredApps({ ...ENV, ADMIN_SUGGESTIONS_KEY_MOODBOW: "short" })).toEqual([]);
    expect(configuredApps({ ...ENV, ADMIN_SUGGESTIONS_URL_MOODBOW: "http://example-ref.supabase.co" })).toEqual([]);
    expect(fixturesOn({ ADMIN_SUGGESTIONS_FIXTURES: "1", VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(fixturesOn({ ADMIN_SUGGESTIONS_FIXTURES: "1", VERCEL_ENV: "preview" } as unknown as NodeJS.ProcessEnv)).toBe(true);
  });
});
