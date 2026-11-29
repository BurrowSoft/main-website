// /admin's own path through the middleware: never the language and country redirects, and always:
//   - 404 where admin isn't allowed: everywhere but Production, unless ADMIN_ON_PREVIEW=1 is set for a Preview that
//     Vercel Authentication protects (and then only with fixtures or staging keys, never Production's);
//   - a strict Content-Security-Policy with a per-request nonce (Next puts it on its own scripts): no inline
//     scripts without it, no third-party hosts, no frames, forms only to this site;
//   - X-Robots-Tag noindex and Cache-Control no-store on every admin response.
import { type NextRequest, NextResponse } from "next/server";

export const isAdminPath = (pathname: string) => pathname === "/admin" || pathname.startsWith("/admin/");

export function adminAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL_ENV === "production") return true;
  if (env.VERCEL_ENV === "preview") return env.ADMIN_ON_PREVIEW === "1";
  return env.NODE_ENV === "development";
}

export function adminCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

const ADMIN_HEADERS = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store, max-age=0", "Referrer-Policy": "no-referrer" };

export function adminMiddleware(req: NextRequest, env: NodeJS.ProcessEnv = process.env): NextResponse {
  if (!adminAllowed(env)) {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", ...ADMIN_HEADERS } });
  }
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = adminCsp(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(ADMIN_HEADERS)) res.headers.set(k, v);
  return res;
}
