import { describe, expect, it } from "vitest";
import { crossedThresholds, levelFor, percentUsed } from "../../src/modules/budgets/budget.logic.js";

describe("budget levels", () => {
  it("switches at exactly 80% and 100%", () => {
    expect(levelFor(7_900, 10_000)).toBe("ok");
    expect(levelFor(8_000, 10_000)).toBe("warning");
    expect(levelFor(9_999, 10_000)).toBe("warning");
    expect(levelFor(10_000, 10_000)).toBe("exceeded");
    expect(levelFor(10_001, 10_000)).toBe("exceeded");
    expect(levelFor(0, 10_000)).toBe("ok");
  });

  it("rounds the percentage down", () => {
    expect(percentUsed(7_500, 10_000)).toBe(75);
    expect(percentUsed(8_999, 10_000)).toBe(89);
    expect(percentUsed(25_000, 10_000)).toBe(250);
  });

  it("finds the thresholds a new expense just crossed", () => {
    expect(crossedThresholds(7_000, 8_500, 10_000)).toEqual([80]);
    expect(crossedThresholds(7_000, 10_500, 10_000)).toEqual([80, 100]);
    expect(crossedThresholds(8_500, 9_000, 10_000)).toEqual([]);
    expect(crossedThresholds(9_900, 10_000, 10_000)).toEqual([100]);
  });
});