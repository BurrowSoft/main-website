// The words for each range and each group of paws, and when the UTC day starts and ends on a reader's clock.
import { describe, expect, it } from "vitest";
import { RANGES } from "./contract";
import { balanceRows, fromToWords, rangeWords, sinceWords } from "./words";

describe("the words for a range", () => {
  it("Today and Yesterday are words of their own, and 3 days read as days", () => {
    expect(rangeWords(1)).toEqual({ filter: "Today", added: "today", title: "today", earned: "Paws earned today" });
    expect(rangeWords("yesterday")).toEqual({ filter: "Yesterday", added: "yesterday", title: "yesterday", earned: "Paws earned yesterday" });
    expect(rangeWords(3)).toEqual({ filter: "Last 3 days", added: "in the last 3 days", title: "last 3 days", earned: "Paws earned, 3 days" });
  });

  it("no range ever says 1 days", () => {
    for (const days of RANGES) expect(Object.values(rangeWords(days)).join(" | "), String(days)).not.toMatch(/\b1 days/);
  });
});

describe("the groups of paws people hold", () => {
  it("six groups, lowest first", () => {
    expect(balanceRows({ "14+": 6, "0": 1, "11-13": 5, "1-3": 2, "7-10": 4, "4-6": 3 })).toEqual([["0 paws", 1], ["1–3", 2], ["4–6", 3], ["7–10", 4], ["11–13", 5], ["14 or more", 6]]);
  });

  it("the four the function sent before", () => {
    expect(balanceRows({ "0": 1, "1-9": 2, "10-49": 3, "50+": 4 })).toEqual([["0 paws", 1], ["1–9", 2], ["10–49", 3], ["50 or more", 4]]);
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

describe("when yesterday started and ended, by the reader's clock", () => {
  it("both ends have their own time and date", () => {
    expect(fromToWords("2026-12-24", "UTC")).toBe("from 00:00 on 24 Dec to 00:00 on 25 Dec, your time");
    expect(fromToWords("2026-12-24", "Asia/Kolkata")).toBe("from 05:30 on 24 Dec to 05:30 on 25 Dec, your time");
    expect(fromToWords("2026-12-24", "America/New_York")).toBe("from 19:00 on 23 Dec to 19:00 on 24 Dec, your time");
    expect(fromToWords("2026-12-31", "UTC")).toBe("from 00:00 on 31 Dec to 00:00 on 1 Jan, your time");
  });

  it("a clock that changes in between gives each end its own hour", () => {
    // New York goes back an hour at 06:00 UTC on 1 November 2026, and forward at 07:00 UTC on 8 March.
    expect(fromToWords("2026-11-01", "America/New_York")).toBe("from 20:00 on 31 Oct to 19:00 on 1 Nov, your time");
    expect(fromToWords("2026-03-08", "America/New_York")).toBe("from 19:00 on 7 Mar to 20:00 on 8 Mar, your time");
  });
});
