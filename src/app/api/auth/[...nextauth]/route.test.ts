// Where /admin isn't allowed (here: no VERCEL_ENV, not development), the sign-in endpoints answer 404 with
// no-store and noindex, before NextAuth sees the request.
import { describe, expect, it } from "vitest";
import { GET, POST } from "./route";

const ctx = { params: Promise.resolve({ nextauth: ["signin", "github"] }) };

describe("the sign-in endpoints where /admin is off", () => {
  it("GET and POST answer 404, not cached, not indexed", async () => {
    for (const handler of [GET, POST]) {
      const res = await handler(new Request("https://example.invalid/api/auth/signin/github", { method: "POST" }), ctx);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    }
  });
});
