// The words for each range, and when the UTC day starts on a reader's clock.
import { describe, expect, it } from "vitest";
import { RANGES } from "./contract";
import { rangeWords, sinceWords } from "./words";

describe("the words for a range", () => {
  it("Today is a word of its own, and 3 days read as days", () => {
    expect(rangeWords(1)).toEqual({ filter: "Today", added: "today", title: "today", earned: "Paws earned today" });
    expect(rangeWords(3)).toEqual({ filter: "Last 3 days", added: "in the last 3 days", title: "last 3 days", earned: "Paws earned, 3 days" });
  });

  it("no range ever says 1 days", () => {
    for (const days of RANGES) expect(Object.values(rangeWords(days)).join(" | "), String(days)).not.toMatch(/\b1 days/);
  });
});

describe("when today started, by the reader's clock", () => {
  const since = (now: string, timeZone: string) => sinceWords("2026-12-25", new Date(now), timeZone);

  it("before their midnight: midnight UTC in their own time, as HH:MM", () => {
    expect(since("2026-12-25T23:59:00Z", "UTC")).toBe("since 00:00 your time");
    expect(since("2026-12-25T18:29:00Z", "Asia/Kolkata")).toBe("since 05:30 your time");
    expect(since("2026-12-25T04:59:00Z", "America/New_York")).toBe("since 19:00 your time");
  });

  it("after their midnight: the same time, yesterday", () => {
    expect(since("2026-12-25T18:30:00Z", "Asia/Kolkata")).toBe("since 05:30 yesterday, your time");
    expect(since("2026-12-25T05:00:00Z", "America/New_York")).toBe("since 19:00 yesterday, your time");
  });
});
