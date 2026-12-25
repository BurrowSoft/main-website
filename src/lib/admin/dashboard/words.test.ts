// The words for each range and each group of paws, and which hours a range's days are on a reader's clock.
import { describe, expect, it } from "vitest";
import { RANGES, rangeOf } from "./contract";
import { balanceRows, dayWords, rangeWords } from "./words";

describe("the words for a range", () => {
  it("Today and Yesterday are words of their own, and 3 days read as days", () => {
    expect(rangeWords(1)).toEqual({ filter: "Today", title: "today", nothing: "Nothing so far today." });
    expect(rangeWords("yesterday")).toEqual({ filter: "Yesterday", title: "yesterday", nothing: "Nothing yesterday." });
    expect(rangeWords(3)).toEqual({ filter: "Last 3 days", title: "last 3 days", nothing: "Nothing in the last 3 days." });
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

// The range and its line, both at the same moment, as the page has them.
const line = (days: string, now: string, timeZone: string) => dayWords(rangeOf(days, new Date(now)), new Date(now), timeZone);
const starts = (at: string) => `Moodbow's day starts at ${at} your time. This is `;

describe("which hours the days picked are, by the reader's clock", () => {
  it("Today, before their midnight: since then", () => {
    expect(line("1", "2026-12-25T23:59:00Z", "Europe/London")).toBe(`${starts("00:00")}everything since then.`);
    expect(line("1", "2026-12-25T18:29:00Z", "Asia/Kolkata")).toBe(`${starts("05:30")}everything since then.`);
    expect(line("1", "2026-12-25T04:59:00Z", "America/New_York")).toBe(`${starts("19:00")}everything since then.`);
  });

  it("Today, after their midnight: it began on their yesterday", () => {
    expect(line("1", "2026-12-25T18:30:00Z", "Asia/Kolkata")).toBe(`${starts("05:30")}everything since 05:30 yesterday.`);
    expect(line("1", "2026-12-25T05:00:00Z", "America/New_York")).toBe(`${starts("19:00")}everything since 19:00 yesterday.`);
  });

  it("Today, on either side of midnight UTC: the next day has begun", () => {
    expect(line("1", "2026-12-25T23:59:00Z", "Asia/Kolkata")).toBe(`${starts("05:30")}everything since 05:30 yesterday.`);
    expect(line("1", "2026-12-26T00:01:00Z", "Asia/Kolkata")).toBe(`${starts("05:30")}everything since then.`);
    expect(line("1", "2026-12-25T23:59:00Z", "America/New_York")).toBe(`${starts("19:00")}everything since 19:00 yesterday.`);
    expect(line("1", "2026-12-26T00:01:00Z", "America/New_York")).toBe(`${starts("19:00")}everything since then.`);
    expect(line("1", "2026-12-26T00:01:00Z", "Europe/London")).toBe(`${starts("00:00")}everything since then.`);
  });

  it("Yesterday: both its ends, with their own dates", () => {
    const now = "2026-12-25T09:00:00Z";
    expect(line("yesterday", now, "Europe/London")).toBe(`${starts("00:00")}00:00 on 24 Dec to 00:00 on 25 Dec.`);
    expect(line("yesterday", now, "Asia/Kolkata")).toBe(`${starts("05:30")}05:30 on 24 Dec to 05:30 on 25 Dec.`);
    expect(line("yesterday", now, "America/New_York")).toBe(`${starts("19:00")}19:00 on 23 Dec to 19:00 on 24 Dec.`);
    expect(line("yesterday", "2027-01-01T09:00:00Z", "UTC")).toBe(`${starts("00:00")}00:00 on 31 Dec to 00:00 on 1 Jan.`);
  });

  it("more days: from when the first one began", () => {
    const now = "2026-12-25T09:00:00Z";
    expect(line("3", now, "Europe/London")).toBe(`${starts("00:00")}everything since 00:00 on 23 Dec.`);
    expect(line("7", now, "Asia/Kolkata")).toBe(`${starts("05:30")}everything since 05:30 on 19 Dec.`);
    expect(line("7", now, "America/New_York")).toBe(`${starts("19:00")}everything since 19:00 on 18 Dec.`);
  });

  it("a clock that changes in between gives each moment its own hour", () => {
    // London goes back an hour on 25 October 2026.
    expect(line("30", "2026-11-10T09:00:00Z", "Europe/London")).toBe(`${starts("00:00")}everything since 01:00 on 12 Oct.`);
    // New York goes back an hour at 06:00 UTC on 1 November 2026, and forward at 07:00 UTC on 8 March.
    expect(line("yesterday", "2026-11-02T09:00:00Z", "America/New_York")).toBe(`${starts("20:00")}20:00 on 31 Oct to 19:00 on 1 Nov.`);
    expect(line("yesterday", "2026-03-09T09:00:00Z", "America/New_York")).toBe(`${starts("19:00")}19:00 on 7 Mar to 20:00 on 8 Mar.`);
  });
});
