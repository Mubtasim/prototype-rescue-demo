import { describe, expect, it } from "vitest";
import { isFull, spotsLeft, twoWeekRange } from "@/lib/schedule";
import { studioParts } from "@/lib/studio-time";

describe("class spots", () => {
  it("shows remaining spots", () => expect(spotsLeft(12, 9)).toBe(3));
  it("a class with every spot taken is full", () => expect(isFull(12, 12)).toBe(true));
  it("a class with a spot left is not full", () => expect(isFull(12, 11)).toBe(false));
});

describe("schedule range", () => {
  it("covers this week and next week, starting Monday in studio time", () => {
    const { from, to } = twoWeekRange(new Date("2026-12-02T12:00:00Z")); // Wed
    expect(studioParts(from)).toMatchObject({ weekday: 1, day: 30, hour: 0, minute: 0 });
    expect((to.getTime() - from.getTime()) / 86400000).toBe(14);
  });
});
