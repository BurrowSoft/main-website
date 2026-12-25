import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { nextKey, nextPath } from "@/lib/admin/next";
import { SignInButton } from "./SignInButton";

// One button: GitHub. Any account but the allowed one comes back here with error=AccessDenied. ?next= is one of
// lib/admin/next.ts's fixed keys (the dashboard sends next=dashboard); anything else lands on the inbox.
export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  const key = nextKey(next);
  if (await isAdmin()) redirect(nextPath(key));
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{key === "dashboard" ? "Moodbow dashboard" : "Suggestions inbox"}</h1>
      {error ? (
        <p role="alert" className="rounded-lg bg-(--warn) p-3 text-(--warn-text)">
          {error === "AccessDenied" ? (key === "dashboard" ? "This account can't open the dashboard." : "This account can't open the inbox.") : "Sign-in didn't work. Please try again."}
        </p>
      ) : null}
      <SignInButton next={key} />
    </section>
  );
}
