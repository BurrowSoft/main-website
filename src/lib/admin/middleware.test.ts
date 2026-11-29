import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "../../middleware";
import { adminAllowed, adminCsp, adminMiddleware, isAdminPath } from "./middleware";

// Test values only: what sign-in needs before /admin answers at all.
const SET = { AUTH_SECRET: "s".repeat(32), AUTH_GITHUB_ID: "client-id", AUTH_GITHUB_SECRET: "client-secret", ADMIN_GITHUB_ID: "12345", NEXTAUTH_URL: "https://example.invalid" };
const env = (e: Record<string, string>) => ({ ...SET, ...e }) as unknown as NodeJS.ProcessEnv;
const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(new URL(path, "https://burrowsoft.com"), { headers });

describe("/admin in the middleware", () => {
  it("is allowed on Production, on a Preview only with ADMIN_ON_PREVIEW=1, and in local development", () => {
    expect(adminAllowed(env({ VERCEL_ENV: "production" }))).toBe(true);
    expect(adminAllowed(env({ VERCEL_ENV: "preview" }))).toBe(false);
    expect(adminAllowed(env({ VERCEL_ENV: "preview", ADMIN_ON_PREVIEW: "1" }))).toBe(true);
    expect(adminAllowed(env({ NODE_ENV: "development" }))).toBe(true);
    expect(adminAllowed(env({ NODE_ENV: "production" }))).toBe(false);
  });

  it("fails closed on Production until sign-in is fully set: each missing or malformed value alone means 404", () => {
    expect(adminAllowed({ VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    for (const [k, bad] of [["AUTH_SECRET", "short"], ["AUTH_GITHUB_ID", " "], ["AUTH_GITHUB_SECRET", ""], ["ADMIN_GITHUB_ID", "a-login"], ["NEXTAUTH_URL", "http://example.invalid"]] as const) {
      expect(adminAllowed(env({ VERCEL_ENV: "production", [k]: bad })), k).toBe(false);
      const { [k]: _gone, ...rest } = SET;
      expect(adminAllowed({ ...rest, VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv), k).toBe(false);
    }
    const res = adminMiddleware(req("/admin/sign-in"), { VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv);
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("answers 404 where it isn't allowed, with noindex and no-store", () => {
    const res = adminMiddleware(req("/admin/suggestions"), env({ VERCEL_ENV: "preview" }));
    expect(res.status).toBe(404);
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("sets a strict CSP with a fresh nonce, noindex and no-store", () => {
    const a = adminMiddleware(req("/admin/suggestions"), env({ VERCEL_ENV: "production" }));
    const b = adminMiddleware(req("/admin/suggestions"), env({ VERCEL_ENV: "production" }));
    const csp = a.headers.get("Content-Security-Policy")!;
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "connect-src 'self'"]) expect(csp).toContain(d);
    expect(csp).not.toMatch(/https?:\/\//);
    expect(b.headers.get("Content-Security-Policy")).not.toBe(csp);
    expect(a.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(a.headers.get("Cache-Control")).toContain("no-store");
    expect(adminCsp("n")).toContain("'nonce-n'");
  });

  it("never sends /admin through the site's language or country redirect", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/suggestions")).toBe(true);
    expect(isAdminPath("/administrator")).toBe(false);
    // A visitor from Thailand with no language cookie: the site would send them to /th; /admin stays put.
    const res = middleware(req("/admin/suggestions", { "x-vercel-ip-country": "TH" }));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status === 200 || res.status === 404).toBe(true);
  });
});
