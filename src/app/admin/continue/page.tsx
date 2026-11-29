// The first page after GitHub. Arriving from a cross-site redirect, the browser holds back the SameSite=Strict
// session cookie for this one request; a same-site hop from here sends it. No session needed on this page.
export default function Continue() {
  return (
    <section className="space-y-3">
      <meta httpEquiv="refresh" content="0;url=/admin/suggestions" />
      <p>Signed in.</p>
      <a href="/admin/suggestions" className="font-medium underline">
        Open the inbox
      </a>
    </section>
  );
}
