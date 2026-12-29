import { describe, expect, it } from "vitest";
import { formatRs, fromPaisa, toPaisa } from "./money.js";

describe("toPaisa", () => {
  it("converts typed rupees to whole paisa without rounding errors", () => {
    expect(toPaisa("450")).toBe(45_000);
    expect(toPaisa(450)).toBe(45_000);
    expect(toPaisa("450.5")).toBe(45_050);
    expect(toPaisa("450.50")).toBe(45_050);
    expect(toPaisa("1,200.25")).toBe(120_025);
    expect(toPaisa(" 12 ")).toBe(1_200);
    expect(toPaisa("0")).toBe(0);
    expect(toPaisa("0.1") + toPaisa("0.2")).toBe(toPaisa("0.3")); // 0.1 + 0.2 is 0.30000000000000004 in floating point
  });

  it("refuses anything that is not a plain amount", () => {
    for (const bad of ["", "abc", "450.555", "-5", "1e3", "4 5 0", "Rs 450", "450.", ".5"]) {
      expect(toPaisa(bad)).toBeNull();
    }
  });
});

describe("formatRs", () => {
  it("shows rupees, with paisa only when there are some", () => {
    expect(formatRs(45_000)).toBe("Rs 450");
    expect(formatRs(45_050)).toBe("Rs 450.50");
    expect(formatRs(120_025)).toBe("Rs 1,200.25");
    expect(formatRs(0)).toBe("Rs 0");
  });

  it("groups digits the Nepali way", () => {
    expect(formatRs(150_000_000)).toBe("Rs 15,00,000");
  });
});

describe("fromPaisa", () => {
  it("fills an edit form with the amount in rupees", () => {
    expect(fromPaisa(45_000)).toBe("450");
    expect(fromPaisa(45_050)).toBe("450.50");
    expect(fromPaisa(45_005)).toBe("450.05");
  });

  it("round-trips with toPaisa", () => {
    for (const paisa of [1, 99, 100, 45_005, 120_025, 9_999_999]) expect(toPaisa(fromPaisa(paisa))).toBe(paisa);
  });
});