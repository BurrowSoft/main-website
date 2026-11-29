import { describe, expect, it } from "vitest";
import { adminGithubId, allowSignIn } from "./auth";

const env = (id?: string) => ({ ADMIN_GITHUB_ID: id }) as unknown as NodeJS.ProcessEnv;

describe("sign-in: one GitHub account, by its numeric id", () => {
  it("lets in only the allowed numeric id, from GitHub", () => {
    expect(allowSignIn("github", 1234567, env("1234567"))).toBe(true);
    expect(allowSignIn("github", "1234567", env("1234567"))).toBe(true);
    expect(allowSignIn("github", 7654321, env("1234567"))).toBe(false);
    expect(allowSignIn("credentials", 1234567, env("1234567"))).toBe(false);
    expect(allowSignIn("github", undefined, env("1234567"))).toBe(false);
  });
  it("lets nobody in when the id isn't set, or isn't a number (a login can change hands)", () => {
    expect(allowSignIn("github", 1234567, env())).toBe(false);
    expect(allowSignIn("github", "someone", env("someone"))).toBe(false);
    expect(adminGithubId(env(" "))).toBeNull();
    expect(adminGithubId(env("12a"))).toBeNull();
  });
});
