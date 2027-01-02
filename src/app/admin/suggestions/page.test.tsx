// The inbox as the server sends it, from a made-up app's answers: a suggestion in each language, one that fails the check
// between good ones, and an answer that isn't the contract's.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../../contracts/admin-suggestions.json";
import Suggestions from "./page";

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/admin/auth", () => ({ isAdmin: async () => true }));
vi.mock("./SignOutButton", () => ({ SignOutButton: () => null }));

const good = { ...contract.fixtures.items[0]!, body: "A good one" };
const id = (n: number) => `5a000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const html = async () => renderToStaticMarkup(await Suggestions({ searchParams: Promise.resolve({}) }));
const answers = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })));

beforeEach(() => {
  vi.stubEnv("ADMIN_SUGGESTIONS_FIXTURES", "");
  vi.stubEnv("ADMIN_SUGGESTIONS_URL_MOODBOW", "https://example-ref.supabase.co");
  vi.stubEnv("ADMIN_SUGGESTIONS_KEY_MOODBOW", "k".repeat(40));
  vi.stubEnv("ADMIN_SUGGESTIONS_URL_PIGGYBOW", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the inbox", () => {
  for (const lang of contract.schemas.$defs.item.properties.lang.enum) {
    it(`shows a suggestion sent in ${lang}, with its language`, async () => {
      answers({ items: [{ ...good, lang }] });
      const out = await html();
      expect(out).toContain("A good one");
      expect(out).toContain(`<span>${lang}</span>`);
      expect(out).not.toContain("couldn&#x27;t be shown");
    });
  }

  it("one that fails the check hides only itself: the others show, with one line and nothing of its content", async () => {
    answers({ items: [{ ...good, id: id(1), body: "First" }, { ...good, id: id(2), body: "Broken text", lang: "xx" }, { ...good, id: id(3), body: "Last" }] });
    const out = await html();
    expect(out).toContain("First");
    expect(out).toContain("Last");
    expect(out).toContain("1 suggestion couldn&#x27;t be shown.");
    expect(out).not.toContain("Broken text");
    expect(out).not.toContain(id(2));
    expect(out).toContain("(3 unread)");
  });

  it("with none left to show it says so, not \"Nothing here\", and Older still works", async () => {
    answers({ items: [{ ...good, lang: "xx" }, { ...good, lang: "yy" }], next: good.created_at, next_id: good.id });
    const out = await html();
    expect(out).toContain("2 suggestions couldn&#x27;t be shown.");
    expect(out).not.toContain("Nothing here");
    expect(out).toContain(">Older</a>");
  });

  it("an empty list is \"Nothing here\"", async () => {
    answers({ items: [] });
    expect(await html()).toContain("Nothing here.");
  });

  it("an answer that isn't the contract's shows its status number, and nothing of its body", async () => {
    answers("<html>some gateway page</html>", 502);
    const out = await html();
    expect(out).toContain("(bad_answer, status 502)");
    expect(out).not.toContain("gateway");
    answers({ items: "none" });
    expect(await html()).toContain("(bad_answer, status 200)");
  });

  it("the contract's own errors show as before", async () => {
    answers({ error: "unauthorized" }, 401);
    expect(await html()).toContain("(unauthorized)");
  });
});
