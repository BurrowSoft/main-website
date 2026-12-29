// The words for each range and each group of paws, a day's average, and which hours a range's days are on a reader's clock.
import { describe, expect, it } from "vitest";
import { type ComeBack, RANGES, rangeOf } from "./contract";
import { average, balanceRows, cameBack, counted, counterNote, dayWords, rangeWords, share } from "./words";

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

describe("a number and its words", () => {
  it("one is singular, none and the rest are plural", () => {
    const late = (n: number) => counted(n, "web payment is late", "web payments are late");
    expect([0, 1, 2, 1234].map(late)).toEqual(["0 web payments are late", "1 web payment is late", "2 web payments are late", "1,234 web payments are late"]);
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

describe("a day's average", () => {
  it("always one decimal, whole numbers too", () => {
    expect([12, 1234.56, 50 / 7, 0.1, 0].map(average)).toEqual(["12.0", "1,234.6", "7.1", "0.1", "0.0"]);
  });

  it("more than nothing is never 0.0: under what one decimal can say, it's <0.1", () => {
    expect([0.04, 1 / 30, 1 / 90, 2 / 30].map(average)).toEqual(["<0.1", "<0.1", "<0.1", "0.1"]);
  });
});

// The range and its line, both at the same moment, as the page has them.
const line = (days: string, now: string, timeZone: string) => dayWords(rangeOf(days, new Date(now)), new Date(now), timeZone);
const starts = (at: string) => `Moodbow's day starts at ${at} your time. This is `;

describe("how many came back", () => {
  const day = (new_users: number, old: number, back: number): ComeBack => ({
    day: "2026-12-20", new_users, old_enough_1d: old, came_back_1d: back, old_enough_3d: 0, came_back_3d: 0, old_enough_7d: new_users, came_back_7d: 0,
  });

  it.each([[1, 4, "25%"], [1, 3, "33%"], [2, 3, "67%"], [4, 4, "100%"], [0, 9, "0%"], [1, 200, "1%"], [1, 201, "<1%"], [1, 5000, "<1%"]])("%i of %i is %s", (part, whole, words) => {
    expect(share(part, whole)).toBe(words);
  });

  it("a day is known once all its people are old enough, whatever some of them did already", () => {
    expect(cameBack([day(8, 8, 2)], 1)).toEqual({ n: 2, share: "25%" });
    expect(cameBack([day(8, 7, 2)], 1)).toBe("too early");
    expect(cameBack([day(8, 0, 0)], 1)).toBe("too early");
  });

  it("each of the three days goes by its own numbers", () => {
    expect(cameBack([day(8, 8, 2)], 3)).toBe("too early");
    expect(cameBack([day(8, 8, 2)], 7)).toEqual({ n: 0, share: "0%" });
  });

  it("nobody joined: nothing to know, which is neither 0 nor too early", () => {
    expect(cameBack([], 1)).toBeNull();
    expect(cameBack([day(0, 0, 0)], 1)).toBeNull();
  });

  it("fewer than five people: too few to say it, but too early first", () => {
    expect(cameBack([day(5, 5, 1)], 1)).toEqual({ n: 1, share: "20%" });
    for (const n of [1, 2, 3, 4]) for (const back of [0, n]) expect(cameBack([day(n, n, back)], 1), `${n} ${back}`).toBe("too few");
    expect(cameBack([day(4, 3, 3)], 1)).toBe("too early");
  });

  it("more days: the people of those with a number together, and none of a day that's too early or has too few", () => {
    expect(cameBack([day(10, 10, 5), day(0, 0, 0), day(90, 90, 0), day(50, 49, 49), day(4, 4, 4)], 1)).toEqual({ n: 5, share: "5%" });
    expect(cameBack([day(4, 4, 4), day(4, 4, 0), day(0, 0, 0)], 1)).toBe("too few");
    expect(cameBack([day(4, 4, 4), day(4, 0, 0)], 1)).toBe("too early");
    expect(cameBack([day(4, 4, 4), day(9, 8, 8)], 1)).toBe("too early");
  });
});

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

// The same with a clock in the answer: the days start `offset` minutes before midnight UTC, at UTC+9 at 15:00 UTC.
const withClock = (days: string, now: string, timeZone: string, offset = 540) => dayWords({ ...rangeOf(days, new Date(now), offset), offset }, new Date(now), timeZone);

describe("which hours they are when the answer has a clock", () => {
  it("their own midnight: no hour, and their own dates", () => {
    const now = "2026-12-25T16:00:00Z";
    expect(withClock("1", now, "Asia/Tokyo")).toBe("Since midnight.");
    expect(withClock("yesterday", now, "Asia/Tokyo")).toBe("All of 25 Dec, midnight to midnight.");
    expect(withClock("3", now, "Asia/Tokyo")).toBe("Since 24 Dec, today included.");
    expect(withClock("7", now, "Asia/Tokyo")).toBe("Since 20 Dec, today included.");
    expect(withClock("30", now, "Asia/Tokyo")).toBe("Since 27 Nov, today included.");
  });

  it("on either side of that midnight, the day it is there", () => {
    expect(withClock("1", "2026-12-25T14:59:59Z", "Asia/Tokyo")).toBe("Since midnight.");
    expect(withClock("yesterday", "2026-12-25T14:59:59Z", "Asia/Tokyo")).toBe("All of 24 Dec, midnight to midnight.");
    expect(withClock("yesterday", "2026-12-25T15:00:00Z", "Asia/Tokyo")).toBe("All of 25 Dec, midnight to midnight.");
    expect(withClock("yesterday", "2026-12-31T15:00:00Z", "Asia/Tokyo")).toBe("All of 31 Dec, midnight to midnight.");
  });

  it("another hour for the reader: the hours, from when the days really start", () => {
    const now = "2026-12-25T16:00:00Z";
    expect(withClock("1", now, "Europe/London")).toBe(`${starts("15:00")}everything since then.`);
    expect(withClock("yesterday", now, "Europe/London")).toBe(`${starts("15:00")}15:00 on 24 Dec to 15:00 on 25 Dec.`);
    expect(withClock("7", now, "Europe/London")).toBe(`${starts("15:00")}everything since 15:00 on 19 Dec.`);
    expect(withClock("1", now, "America/New_York")).toBe(`${starts("10:00")}everything since then.`);
    expect(withClock("yesterday", now, "America/New_York")).toBe(`${starts("10:00")}10:00 on 24 Dec to 10:00 on 25 Dec.`);
    expect(withClock("7", now, "America/New_York")).toBe(`${starts("10:00")}everything since 10:00 on 19 Dec.`);
    // After their own midnight.
    expect(withClock("1", "2026-12-26T09:00:00Z", "Europe/London")).toBe(`${starts("15:00")}everything since 15:00 yesterday.`);
    expect(withClock("1", "2026-12-26T09:00:00Z", "America/New_York")).toBe(`${starts("10:00")}everything since 10:00 yesterday.`);
  });

  it("a clock at UTC: midnight in London in winter, and not in New York", () => {
    const now = "2026-12-25T09:00:00Z";
    expect(withClock("1", now, "Europe/London", 0)).toBe("Since midnight.");
    expect(withClock("yesterday", now, "Europe/London", 0)).toBe("All of 24 Dec, midnight to midnight.");
    expect(withClock("1", now, "America/New_York", 0)).toBe(`${starts("19:00")}everything since 19:00 yesterday.`);
  });

  it("30 days over London's clock change: each end has its own hour, and it's no midnight unless both are", () => {
    // London goes back an hour on 25 October 2026.
    const now = "2026-11-10T09:00:00Z";
    expect(withClock("30", now, "Europe/London")).toBe(`${starts("15:00")}everything since 16:00 on 11 Oct.`);
    // The last day starts at their midnight, and the first one didn't.
    expect(withClock("30", now, "Europe/London", 0)).toBe(`${starts("00:00")}everything since 01:00 on 12 Oct.`);
    // The other way round.
    expect(withClock("30", now, "Europe/London", 60)).toBe(`${starts("23:00")}everything since 00:00 on 12 Oct.`);
    // And with no change in between.
    expect(withClock("7", now, "Europe/London", 0)).toBe("Since 4 Nov, today included.");
  });

  it("the day London's clock changes: it doesn't end, or start, at midnight", () => {
    // Forward at 01:00 UTC on 29 March 2026.
    expect(withClock("yesterday", "2026-03-30T09:00:00Z", "Europe/London", 0)).toBe(`${starts("00:00")}00:00 on 29 Mar to 01:00 on 30 Mar.`);
    expect(withClock("yesterday", "2026-10-26T09:00:00Z", "Europe/London", 0)).toBe(`${starts("01:00")}01:00 on 25 Oct to 00:00 on 26 Oct.`);
    expect(withClock("1", "2026-03-29T22:59:00Z", "Europe/London", 0)).toBe("Since midnight.");
    // 00:30 on 30 March for them, and Moodbow's day of the 29th isn't over.
    expect(withClock("1", "2026-03-29T23:30:00Z", "Europe/London", 0)).toBe(`${starts("00:00")}everything since 00:00 yesterday.`);
  });
});

describe("the counters' days from before the clock", () => {
  const clock = { offset_min: 540, from: "2026-12-20" };

  it("while the range has a day before the clock's first one: from when, and which hours the others ran", () => {
    for (const first of ["2026-12-19", "2026-11-26"]) expect(counterNote(first, clock), first).toBe(" Follows your midnight from 20 Dec on. Earlier days ran from 09:00 to 09:00.");
    for (const first of ["2026-12-20", "2026-12-21", "2027-01-01"]) expect(counterNote(first, clock), first).toBe("");
  });

  it("the hour is 00:00 UTC by the clock, also west of UTC", () => {
    expect(counterNote("2026-12-19", { ...clock, offset_min: -300 })).toBe(" Follows your midnight from 20 Dec on. Earlier days ran from 19:00 to 19:00.");
  });

  it("nothing for UTC days: no clock, one at 0 or one that can't be, or no first day (or one that is no date)", () => {
    for (const other of [undefined, { ...clock, offset_min: 0 }, { ...clock, offset_min: 9999 }, { ...clock, from: null }]) expect(counterNote("2026-12-19", other), JSON.stringify(other)).toBe("");
    for (const from of ["2026-13-01", "2026-12-99", "2099-99-99", "2027-02-29", "2027-02-30"]) expect(counterNote("2026-12-19", { ...clock, from }), from).toBe("");
    expect(counterNote("2026-12-19", { ...clock, from: "2028-02-29" })).toBe(" Follows your midnight from 29 Feb on. Earlier days ran from 09:00 to 09:00.");
  });
});
