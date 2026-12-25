import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOODBOW_APP_STORE_URL, MOODBOW_PLAY_URL } from "./site";

// Moodbow is on Google Play and the web, not in the App Store (UX, 25 Dec 2026).
describe("Moodbow's stores", () => {
  it("Google Play only", () => {
    expect(MOODBOW_PLAY_URL).toBe("https://play.google.com/store/apps/details?id=com.burrowsoft.moodbow");
    expect(MOODBOW_APP_STORE_URL).toBeNull();
  });

  it("no file of the site holds Moodbow's number in the App Store", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((name) => `src/${name.split("\\").join("/")}`)
      .filter((name) => /\.(tsx?|json)$/.test(name) && name !== "src/lib/site.test.ts");
    expect(files).toContain("src/app/[locale]/page.tsx");
    expect(files.filter((name) => readFileSync(name, "utf8").includes("id6824469255"))).toEqual([]);
  });
});
