import { describe, expect, it } from "vitest";
import { assessAnomaly } from "../../src/modules/ai/anomaly.logic.js";

const usual = [40_000, 45_000, 50_000, 42_000, 48_000, 46_000];

describe("anomaly detection", () => {
  it("flags an amount far above the usual", () => {
    expect(assessAnomaly(500_000, usual)).toEqual({ medianPaisa: 45_500, ratio: 11 });
  });

  it("ignores amounts close to the usual", () => {
    expect(assessAnomaly(60_000, usual)).toBeNull();
    expect(assessAnomaly(90_000, usual)).toBeNull(); // under 2x
  });

  it("needs enough history to know what normal is", () => {
    expect(assessAnomaly(500_000, usual.slice(0, 4))).toBeNull();
  });

  it("never flags small purchases, however unusual", () => {
    expect(assessAnomaly(49_000, [1_000, 1_000, 1_000, 1_000, 1_000])).toBeNull();
  });

  it("uses a plain multiple when the history is identical", () => {
    const same = [100_000, 100_000, 100_000, 100_000, 100_000];
    expect(assessAnomaly(250_000, same)).toBeNull();
    expect(assessAnomaly(300_000, same)).toEqual({ medianPaisa: 100_000, ratio: 3 });
  });

  it("is not thrown off by one earlier outlier", () => {
    const withOutlier = [...usual, 900_000];
    expect(assessAnomaly(500_000, withOutlier)).not.toBeNull();
  });
});