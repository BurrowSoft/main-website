import { nextPath } from "@/lib/admin/next";

// The first page after GitHub. Arriving from a cross-site redirect, the browser holds back the SameSite=Strict
// session cookie for this one request; a same-site hop from here sends it. No session needed on this page.
// ?next= is one of lib/admin/next.ts's fixed keys; anything else (or nothing) goes to the inbox.
export default async function Continue({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const to = nextPath((await searchParams).next);
  return (
    <section className="space-y-3">
      <meta httpEquiv="refresh" content={`0;url=${to}`} />
      <p>Signed in.</p>
      <a href={to} className="font-medium underline">
        {to === "/admin/suggestions" ? "Open the inbox" : "Continue"}
      </a>
    </section>
  );
}
