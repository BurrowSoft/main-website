// The lease page's one request. {password}: the lessor's side, to show. {password, form}: the finished PDF.
// Nothing that is sent here is stored or written to a log.
import { openDoor, presets } from "@/lib/lease/door";
import { checkLease } from "@/lib/lease/form";
import { leasePdf } from "@/lib/lease/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
const say = (status: number, error: string) => Response.json({ error }, { status, headers: HEADERS });

export async function POST(req: Request) {
  let body: { password?: unknown; form?: unknown };
  try {
    const text = await req.text();
    if (text.length > 20_000) return say(413, "That's too much text.");
    body = JSON.parse(text) ?? {};
  } catch {
    return say(400, "That didn't work. Please try again.");
  }
  const visitor = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const door = openDoor(body.password, visitor);
  if (door === "off") return say(503, "This page isn't set up yet.");
  if (door === "wait") return say(429, "Too many wrong passwords. Please try again in 15 minutes.");
  if (door === "wrong") {
    await new Promise((r) => setTimeout(r, 1000));
    return say(401, "That password isn't right.");
  }
  const lessor = presets()!;
  if (body.form === undefined) return Response.json({ presets: lessor }, { headers: HEADERS });
  const checked = checkLease(body.form);
  if ("error" in checked) return say(400, checked.error);
  try {
    const pdf = await leasePdf(checked.form, lessor);
    return new Response(new Uint8Array(pdf), {
      headers: { ...HEADERS, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="lease-agreement-${checked.form.start}.pdf"` },
    });
  } catch (e) {
    // The kind of error only: its message could hold what was typed.
    console.error(`[lease] pdf ${e instanceof Error ? e.name : "error"}`);
    return say(500, "The PDF couldn't be made. Please try again.");
  }
}
