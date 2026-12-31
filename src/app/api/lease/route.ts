// The lease page's one request. {password}: the lessor's side and the last agreement, to show. {password, form}: the finished PDF.
// Nothing that is sent here is stored or written to a log.
import { lastLease, openDoor, presets } from "@/lib/lease/door";
import { checkLease } from "@/lib/lease/form";
import { leasePdf } from "@/lib/lease/pdf";
import { langOf, UI } from "@/lib/lease/ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
const say = (status: number, error: string) => Response.json({ error }, { status, headers: HEADERS });

export async function POST(req: Request) {
  let body: { password?: unknown; form?: unknown; lang?: unknown };
  try {
    const text = await req.text();
    if (text.length > 20_000) return say(413, UI.th.tooMuch);
    body = JSON.parse(text) ?? {};
  } catch {
    return say(400, UI.th.failed);
  }
  const lang = langOf(body.lang), t = UI[lang];
  const visitor = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const door = openDoor(body.password, visitor);
  if (door === "off") return say(503, t.notSet);
  if (door === "wait") return say(429, t.wait);
  if (door === "wrong") {
    await new Promise((r) => setTimeout(r, 1000));
    return say(401, t.wrong);
  }
  const lessor = presets()!;
  if (body.form === undefined) return Response.json({ presets: lessor, last: lastLease() }, { headers: HEADERS });
  const checked = checkLease(body.form, lang);
  if ("error" in checked) return say(400, checked.error);
  try {
    const pdf = await leasePdf(checked.form, lessor);
    return new Response(new Uint8Array(pdf), {
      headers: { ...HEADERS, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="lease-agreement-${checked.form.start}.pdf"` },
    });
  } catch (e) {
    // The kind of error only: its message could hold what was typed.
    console.error(`[lease] pdf ${e instanceof Error ? e.name : "error"}`);
    return say(500, t.noPdf);
  }
}
