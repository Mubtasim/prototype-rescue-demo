import { describe, expect, it } from "vitest";
import { isFull, spotsLeft, twoWeekRange } from "@/lib/schedule";

describe("class spots", () => {
  it("shows remaining spots", () => expect(spotsLeft(12, 9)).toBe(3));
  it("a class with every spot taken is full", () => expect(isFull(12, 12)).toBe(true));
  it("a class with a spot left is not full", () => expect(isFull(12, 11)).toBe(false));
});

describe("schedule range", () => {
  it("covers this week and next week, starting Monday", () => {
    const { from, to } = twoWeekRange(new Date(2026, 11, 2)); // Wed
    expect(from.getDay()).toBe(1);
    expect(from.getDate()).toBe(30);
    expect((to.getTime() - from.getTime()) / 86400000).toBe(14);
  });
});
