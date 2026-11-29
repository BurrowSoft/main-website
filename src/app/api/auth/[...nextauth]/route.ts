// The sign-in endpoints for /admin (GitHub). The decisions are in src/lib/admin/auth.ts. Where /admin isn't
// allowed (src/lib/admin/middleware.ts), these answer 404 too, with no-store and noindex.
import NextAuth from "next-auth";
import { authOptions } from "@/lib/admin/auth";
import { adminAllowed } from "@/lib/admin/middleware";

const nextAuth = NextAuth(authOptions);

type Ctx = { params: Promise<{ nextauth: string[] }> };

async function handler(req: Request, ctx: Ctx) {
  if (!adminAllowed()) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  const res: Response = await nextAuth(req, ctx);
  // A copy, since a redirect's headers can be immutable.
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export { handler as GET, handler as POST };
