"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import type { NextKey } from "@/lib/admin/next";

// After GitHub, the session cookie is SameSite=Strict, so the first page is /admin/continue, a same-site hop that
// then opens the inbox (or the page ?next= names, one of lib/admin/next.ts's fixed keys) with the cookie sent.
export function SignInButton({ next = null }: { next?: NextKey | null }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signIn("github", { callbackUrl: next ? `/admin/continue?next=${next}` : "/admin/continue" });
      }}
      className="rounded-lg bg-(--ink) px-4 py-2 font-medium text-(--surface) disabled:opacity-60"
    >
      Sign in with GitHub
    </button>
  );
}
