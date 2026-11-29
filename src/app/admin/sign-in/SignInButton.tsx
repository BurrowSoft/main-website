"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

// After GitHub, the session cookie is SameSite=Strict, so the first page is /admin/continue, a same-site hop that
// then opens the inbox with the cookie sent.
export function SignInButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signIn("github", { callbackUrl: "/admin/continue" });
      }}
      className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-60"
    >
      Sign in with GitHub
    </button>
  );
}
