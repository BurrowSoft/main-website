// Sign-in for /admin: GitHub, one account only. Every value comes from the server's environment, never from code:
//   AUTH_SECRET          signs the session (32+ random bytes)
//   AUTH_GITHUB_ID       the GitHub OAuth app's client id
//   AUTH_GITHUB_SECRET   its client secret
//   ADMIN_GITHUB_ID      the one GitHub account allowed in: its NUMERIC user id (never a login, which can change hands)
//   NEXTAUTH_URL         this site's origin on Production (the OAuth callback's base)
// Sign-in refuses every other account. The session is a signed JWT in an HttpOnly, Secure, SameSite=Strict cookie
// that lasts 8 hours. Every page, server action and route handler that touches suggestions calls isAdmin() itself.
import "server-only";
import type { NextAuthOptions, Session } from "next-auth";
import { getServerSession } from "next-auth";
import GitHubProvider from "next-auth/providers/github";

const EIGHT_HOURS = 8 * 60 * 60;

// The allowed id, or null when it isn't set (then nobody gets in).
export function adminGithubId(env: NodeJS.ProcessEnv = process.env): string | null {
  const id = env.ADMIN_GITHUB_ID?.trim();
  return id && /^[0-9]+$/.test(id) ? id : null;
}

// The sign-in decision alone, so it can be tested without GitHub.
export function allowSignIn(provider: string | undefined, profileId: unknown, env: NodeJS.ProcessEnv = process.env): boolean {
  const allowed = adminGithubId(env);
  return provider === "github" && allowed !== null && (typeof profileId === "number" || typeof profileId === "string") && String(profileId) === allowed;
}

const secureCookie = (name: string, sameSite: "strict" | "lax") => ({
  name,
  options: { httpOnly: true, sameSite, path: "/", secure: true },
});

export const authOptions: NextAuthOptions = {
  secret: process.env.AUTH_SECRET,
  providers: [
    GitHubProvider({
      clientId: process.env.AUTH_GITHUB_ID ?? "",
      clientSecret: process.env.AUTH_GITHUB_SECRET ?? "",
      // Only the public profile: the numeric id is all we use. No email, no repo access.
      authorization: { params: { scope: "read:user" } },
    }),
  ],
  session: { strategy: "jwt", maxAge: EIGHT_HOURS },
  jwt: { maxAge: EIGHT_HOURS },
  // The session cookie is Strict. The OAuth round trip's own cookies (state, PKCE, callback) stay Lax: GitHub's
  // redirect back is cross-site, and they must arrive with it.
  cookies: {
    sessionToken: secureCookie("__Secure-admin.session", "strict"),
    callbackUrl: secureCookie("__Secure-admin.callback", "lax"),
    csrfToken: secureCookie("__Host-admin.csrf", "strict"),
    state: secureCookie("__Secure-admin.state", "lax"),
    pkceCodeVerifier: secureCookie("__Secure-admin.pkce", "lax"),
  },
  pages: { signIn: "/admin/sign-in", error: "/admin/sign-in" },
  callbacks: {
    signIn: ({ account, profile }) => allowSignIn(account?.provider, (profile as { id?: unknown } | undefined)?.id),
    jwt: ({ token, account, profile }) => {
      if (account?.provider === "github" && profile) token.gid = String((profile as { id?: unknown }).id ?? "");
      return token;
    },
    session: ({ session, token }) => ({ ...session, gid: typeof token.gid === "string" ? token.gid : undefined }) as Session,
  },
};

// The check every admin page, action and route makes: a session whose GitHub id is the allowed one.
export async function isAdmin(): Promise<boolean> {
  const allowed = adminGithubId();
  if (!allowed) return false;
  const session = (await getServerSession(authOptions)) as (Session & { gid?: string }) | null;
  return session?.gid === allowed;
}
