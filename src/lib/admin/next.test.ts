// ?next= only ever names one of the fixed pages.
import { describe, expect, it } from "vitest";
import { nextKey, nextPath } from "./next";

describe("the sign-in landing page", () => {
  it("knows the dashboard key", () => {
    expect(nextKey("dashboard")).toBe("dashboard");
    expect(nextPath("dashboard")).toBe("/admin/moodbow/dashboard");
  });
  it("sends anything else to the inbox: no URLs, no paths, no prototype keys", () => {
    for (const v of [undefined, "", "https://example.com", "//example.com", "/admin/moodbow/dashboard", "toString", "__proto__", "constructor", ["dashboard"]]) {
      expect(nextKey(v), String(v)).toBeNull();
      expect(nextPath(v), String(v)).toBe("/admin/suggestions");
    }
  });
});
