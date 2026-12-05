import { describe, expect, it } from "vitest";
import {
  assertTimeZone,
  fromStudioInputValue,
  studioDayKey,
  studioFormat,
  studioTwoWeekRange,
  studioWallTimeToDate,
  toStudioInputValue,
  zoneCity,
} from "@/lib/studio-time";

// These tests pass the zone explicitly and are also run under several machine
// time zones (TZ=… npm test), so they prove the result doesn't depend on the viewer.
const ZURICH = "Europe/Zurich";

describe("studio wall time ↔ instant", () => {
  it("07:00 in Zurich in winter is 06:00 UTC", () => {
    expect(studioWallTimeToDate(2026, 12, 7, 7, 0, ZURICH).toISOString()).toBe(
      "2026-12-07T06:00:00.000Z",
    );
  });
  it("07:00 in Zurich in summer is 05:00 UTC", () => {
    expect(studioWallTimeToDate(2027, 7, 5, 7, 0, ZURICH).toISOString()).toBe(
      "2027-07-05T05:00:00.000Z",
    );
  });
  it("handles the daylight-saving switch days", () => {
    // Spring forward: 28 Mar 2027 02:00 → 03:00; autumn back: 31 Oct 2027 03:00 → 02:00.
    expect(studioWallTimeToDate(2027, 3, 28, 7, 0, ZURICH).toISOString()).toBe(
      "2027-03-28T05:00:00.000Z",
    );
    expect(studioWallTimeToDate(2027, 10, 31, 19, 0, ZURICH).toISOString()).toBe(
      "2027-10-31T18:00:00.000Z",
    );
    // 02:30 doesn't exist that spring morning: it moves forward by the jump.
    expect(studioWallTimeToDate(2027, 3, 28, 2, 30, ZURICH).toISOString()).toBe(
      "2027-03-28T01:30:00.000Z",
    );
  });
  it("round-trips the admin form value", () => {
    const iso = fromStudioInputValue("2026-12-12T19:00", ZURICH);
    expect(iso).toBe("2026-12-12T18:00:00.000Z");
    expect(toStudioInputValue(iso, ZURICH)).toBe("2026-12-12T19:00");
  });
  it("rejects an empty form value with a clear message", () => {
    expect(() => fromStudioInputValue("", ZURICH)).toThrow(/Pick a date/);
  });
});

describe("what members read", () => {
  // The bug from the audit: a 7 pm Saturday class showed as 01:00 Sunday in Dhaka.
  const saturdayEvening = new Date("2026-12-12T18:00:00Z"); // 19:00 Sat in Zurich, 00:00 Sun in Dhaka

  it("shows studio time and the studio's day", () => {
    expect(studioFormat.time(saturdayEvening, ZURICH)).toBe("19:00");
    expect(studioFormat.weekdayShort(saturdayEvening, ZURICH)).toBe("Sat");
    expect(studioFormat.dayMonth(saturdayEvening, ZURICH)).toBe("12 Dec");
    expect(studioFormat.dayHeading(saturdayEvening, ZURICH)).toBe("Saturday, 12 December");
    expect(studioFormat.full(saturdayEvening, ZURICH)).toBe("Sat 12 Dec, 19:00");
    expect(studioDayKey(saturdayEvening, ZURICH)).toBe("2026-12-12");
  });
  it("other zones would see a different day (why the studio zone matters)", () => {
    expect(studioDayKey(saturdayEvening, "Asia/Dhaka")).toBe("2026-12-13");
  });
});

describe("schedule weeks", () => {
  it("start on Monday 00:00 studio time", () => {
    // Sunday 23:30 in Zurich = already Monday in Dhaka; the studio is still in the old week.
    const sundayLate = new Date("2026-12-06T22:30:00Z");
    const r = studioTwoWeekRange(sundayLate, ZURICH);
    expect(r.from.toISOString()).toBe("2026-11-29T23:00:00.000Z"); // Mon 30 Nov 00:00 Zurich
    expect(r.nextWeek.toISOString()).toBe("2026-12-06T23:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-13T23:00:00.000Z");
  });
  it("cross month and year ends", () => {
    const r = studioTwoWeekRange(new Date("2026-12-31T12:00:00Z"), ZURICH); // Thu
    expect(r.from.toISOString()).toBe("2026-12-27T23:00:00.000Z"); // Mon 28 Dec
    expect(r.to.toISOString()).toBe("2027-01-10T23:00:00.000Z"); // Mon 11 Jan
  });
  it("span the daylight-saving switch (one week is 167 hours)", () => {
    const r = studioTwoWeekRange(new Date("2027-03-24T12:00:00Z"), ZURICH);
    expect((r.nextWeek.getTime() - r.from.getTime()) / 3_600_000).toBe(167);
  });
});

describe("configuration", () => {
  it("refuses an unknown zone", () => {
    expect(() => assertTimeZone("Mars/Olympus")).toThrow(/Unknown studio time zone/);
  });
  it("labels the zone by city", () => {
    expect(zoneCity("America/New_York")).toBe("New York");
  });
});
