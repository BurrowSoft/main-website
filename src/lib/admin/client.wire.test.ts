// The client through Node's real fetch to a local echo server: the headers that actually leave this server, not
// the ones the code passes in. Node's fetch adds sec-fetch-mode: cors on its own; contract v2.2 lets that through
// and refuses only a request with an Origin or a Sec-Fetch-Site header, as a browser always sends one of them.
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import contract from "../../../contracts/admin-suggestions.json";
import { list } from "./client";
import { type Item, listRequest } from "./contract";

const KEY = "k".repeat(40);
const ENV = { ADMIN_SUGGESTIONS_URL_MOODBOW: "https://example-ref.supabase.co", ADMIN_SUGGESTIONS_KEY_MOODBOW: KEY, VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv;
const items = contract.fixtures.items as Item[];

// The function's v2.2 browser check, on headers as Node's server reads them (lowercased).
const lower = (h: Record<string, string>) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
const isBrowser = (h: IncomingHttpHeaders | Record<string, string>) => h.origin !== undefined || h["sec-fetch-site"] !== undefined;

type Exchange = { name: string; request: { headers: Record<string, string> }; also?: { headers: Record<string, string> }; response: { status: number } };
const exchanges = contract.fixtures.exchanges as unknown as Exchange[];
const byName = (start: string) => exchanges.find((e) => e.name.startsWith(start))!;

let server: Server;
let base = "";
const received: { url: string; method: string; headers: IncomingHttpHeaders }[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    received.push({ url: req.url ?? "", method: req.method ?? "", headers: req.headers });
    req.resume();
    req.on("end", () => {
      const forbidden = isBrowser(req.headers);
      res.writeHead(forbidden ? 403 : 200, { "content-type": "application/json" });
      res.end(JSON.stringify(forbidden ? { error: "forbidden" } : { items: items.slice(0, 2) }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((done) => server.close(() => done())));

describe("the check this test's server applies is the contract's v2.2 check", () => {
  it("Origin or Sec-Fetch-Site is a browser; no Sec-Fetch at all, or only Sec-Fetch-Mode, is a server", () => {
    const browser = byName("a browser request");
    expect(browser.response.status).toBe(403);
    expect(isBrowser(lower(browser.request.headers))).toBe(true);
    expect(isBrowser(lower(browser.also!.headers))).toBe(true);
    for (const start of ["a server request", "a server-side fetch"]) {
      const ex = byName(start);
      expect(ex.response.status, start).toBe(200);
      expect(isBrowser(lower(ex.request.headers)), start).toBe(false);
    }
  });
});

describe("the client, through Node's real fetch", () => {
  it("the request that arrives carries the key, and no Origin, Sec-Fetch-Site or cookie, so the function lets it through", async () => {
    received.length = 0;
    // Node's own fetch, with the client's own init; only the host is swapped for the local server.
    const viaLocal = ((url: string | URL, init?: RequestInit) => fetch(base + new URL(String(url)).pathname, init)) as typeof fetch;
    const res = await list("moodbow", listRequest({ limit: 2 }), { env: ENV, fetchImpl: viaLocal });
    expect(received).toHaveLength(1);
    const got = received[0]!;
    expect(got.method).toBe("POST");
    expect(got.url).toBe("/functions/v1/admin-suggestions");
    expect(got.headers["x-admin-key"]).toBe(KEY);
    expect(got.headers.origin).toBeUndefined();
    expect(got.headers["sec-fetch-site"]).toBeUndefined();
    expect(got.headers.cookie).toBeUndefined();
    expect(res).toEqual({ ok: true, value: { items: items.slice(0, 2), skipped: 0 } });
  });
});
