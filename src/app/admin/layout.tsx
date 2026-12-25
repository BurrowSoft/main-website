// /admin: English only, signed in, never indexed. Its own root (not under [locale]), so the site's language and
// country handling never touches it. The middleware sets its CSP (with a nonce), noindex and no-store.
import type { Metadata, Viewport } from "next";
import "../globals.css";
import theme from "./theme.module.css";

export const metadata: Metadata = {
  title: "BurrowSoft admin",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

// Always dark. Said in the page's head too, so the browser doesn't show a white page before the styles arrive.
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#121018" };

// Every admin page renders per request (the CSP nonce and the session check are per request).
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={theme.admin}>
      <body className="min-h-screen font-sans antialiased">
        <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
