import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { SignInButton } from "./SignInButton";

// One button: GitHub. Any account but the allowed one comes back here with error=AccessDenied.
export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await isAdmin()) redirect("/admin/suggestions");
  const { error } = await searchParams;
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Suggestions inbox</h1>
      {error ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
          {error === "AccessDenied" ? "This account can't open the inbox." : "Sign-in didn't work. Please try again."}
        </p>
      ) : null}
      <SignInButton />
    </section>
  );
}
