import { describe, expect, it } from "vitest";
import { projectMonth } from "../../src/modules/ai/forecast.logic.js";

describe("month-end forecast", () => {
  it("projects the current pace when it agrees with history", () => {
    const r = projectMonth({ spentPaisa: 1_000_000, dayOfMonth: 10, daysInMonth: 30, historyTotals: [3_000_000, 2_800_000, 3_200_000] });
    expect(r.pacePaisa).toBe(3_000_000);
    expect(r.historyAvgPaisa).toBe(3_000_000);
    expect(r.projectedPaisa).toBe(3_000_000);
    expect(r.confidence).toBe("high");
  });

  it("trusts what was actually spent once the month is over", () => {
    const r = projectMonth({ spentPaisa: 1_000_000, dayOfMonth: 30, daysInMonth: 30, historyTotals: [3_000_000] });
    expect(r.projectedPaisa).toBe(1_000_000);
    expect(r.confidence).toBe("medium");
  });

  it("falls back to the pace when there is no history, with low confidence early on", () => {
    const r = projectMonth({ spentPaisa: 500_000, dayOfMonth: 10, daysInMonth: 30, historyTotals: [] });
    expect(r.projectedPaisa).toBe(1_500_000);
    expect(r.historyAvgPaisa).toBeNull();
    expect(r.confidence).toBe("low");
  });

  it("is zero when nothing was spent and there is no history", () => {
    expect(projectMonth({ spentPaisa: 0, dayOfMonth: 5, daysInMonth: 30, historyTotals: [] }).projectedPaisa).toBe(0);
  });

  it("never projects less than what is already spent", () => {
    for (const spent of [0, 1, 999, 50_000]) {
      for (let day = 1; day <= 31; day++) {
        const r = projectMonth({ spentPaisa: spent, dayOfMonth: day, daysInMonth: 31, historyTotals: [100, 200] });
        expect(r.projectedPaisa).toBeGreaterThanOrEqual(spent);
      }
    }
  });

  it("copes with out-of-range days", () => {
    expect(() => projectMonth({ spentPaisa: 100, dayOfMonth: 0, daysInMonth: 30, historyTotals: [] })).not.toThrow();
    expect(projectMonth({ spentPaisa: 100, dayOfMonth: 40, daysInMonth: 30, historyTotals: [] }).projectedPaisa).toBe(100);
  });
});