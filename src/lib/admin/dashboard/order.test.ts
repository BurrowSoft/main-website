// Google's order number: which ones are asked for, how, and that nothing but the four parts comes back.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findOrder, orderNumber } from "./order";
import { orderAction } from "@/app/admin/moodbow/dashboard/actions";

let admin = true;
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirected ${to}`); } }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => admin }));

const ORDER = "GPA.1234-5678-9012-34567";
const KEY = "k".repeat(40);
const ENV = { ADMIN_SUGGESTIONS_URL_MOODBOW: "https://example-ref.supabase.co", ADMIN_SUGGESTIONS_KEY_MOODBOW: KEY, VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv;
const answer = (status: number, body: unknown) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
const PACK = { pack: "paws_25", bought_at: "2026-12-28T10:20:00Z", used: false, refunded_at: null };

beforeEach(() => {
  admin = true;
  vi.unstubAllEnvs();
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
});

describe("the order number", () => {
  it("only Google's form counts, with spaces around it or in small letters too", () => {
    expect([` ${ORDER} `, ORDER.toLowerCase()].map(orderNumber)).toEqual([ORDER, ORDER]);
    for (const x of ["", "GPA", "GPA.1234-5678-9012-3456", `${ORDER}..0`, `${ORDER}\n${ORDER}`, "someone@example.com", null, 5]) expect(orderNumber(x), String(x)).toBeNull();
  });

  it("goes in the body, never in the address", async () => {
    const fetchImpl = answer(200, { order: PACK });
    expect(await findOrder(ORDER, { env: ENV, fetchImpl: fetchImpl as unknown as typeof fetch })).toEqual({ ok: true, order: PACK });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://example-ref.supabase.co/functions/v1/admin-dashboard");
    expect(JSON.parse(String(init?.body))).toEqual({ order: ORDER });
  });

  it("anything else in the answer is dropped, and one of another form is an error", async () => {
    const ask = (status: number, body: unknown) => findOrder(ORDER, { env: ENV, fetchImpl: answer(status, body) as unknown as typeof fetch });
    expect(await ask(200, { order: { ...PACK, user_id: "someone" } })).toEqual({ ok: true, order: PACK });
    expect(await ask(200, { order: null })).toEqual({ ok: true, order: null });
    for (const [status, body] of [[200, {}], [200, null], [200, { order: { ...PACK, used: "no" } }], [200, { order: { ...PACK, bought_at: "soon" } }], [400, { error: "invalid_value" }]] as const) expect(await ask(status, body)).toEqual({ ok: false });
    expect(await findOrder(ORDER, { env: {} as NodeJS.ProcessEnv })).toEqual({ ok: false });
  });
});

describe("the box's answer", () => {
  const ask = (order: string) => {
    const form = new FormData();
    form.set("order", order);
    return orderAction("", form);
  };

  it.each([
    ["GPA.1234-5678-9012-34567", "GPA.1234-5678-9012-34567: 25 paws, bought on 28 December 2026 (UTC). Not used. Not refunded."],
    ["GPA.1234-5678-9012-34561", "GPA.1234-5678-9012-34561: 25 paws, bought on 28 December 2026 (UTC). Used. Not refunded."],
    ["GPA.1234-5678-9012-34562", "GPA.1234-5678-9012-34562: 25 paws, bought on 28 December 2026 (UTC). Not used. Refunded on 29 December 2026 (UTC)."],
    ["GPA.1234-5678-9012-34560", "GPA.1234-5678-9012-34560: no pack of paws with this number. It may be an order for Plus, or the account has been deleted."],
    ["hello", "That isn't an order number of Google Play. It looks like GPA.1234-5678-9012-34567."],
  ])("%s", async (order, words) => {
    expect(await ask(order)).toBe(words);
  });

  it("nobody but the owner gets an answer", async () => {
    admin = false;
    await expect(ask(ORDER)).rejects.toThrow("redirected /admin/sign-in?next=dashboard");
  });
});
