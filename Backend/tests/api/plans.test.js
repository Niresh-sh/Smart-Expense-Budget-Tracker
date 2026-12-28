import { describe, expect, it } from "vitest";
import { PLANS, PRO_PRICES, publicLimits } from "../../src/config/plans.js";
import { effectiveTier } from "../../src/modules/billing/tier.js";
import { advance } from "../../src/modules/recurring/recurring.logic.js";
import { dateOnlyToNpt } from "../../src/utils/month.js";

const future = new Date(Date.now() + 86_400_000);
const past = new Date(Date.now() - 86_400_000);

describe("effective plan", () => {
  it("is Pro only while the end date is in the future", () => {
    expect(effectiveTier({ tier: "pro", proUntil: future })).toBe("pro");
    expect(effectiveTier({ tier: "pro", proUntil: past })).toBe("free");
    expect(effectiveTier({ tier: "pro", proUntil: null })).toBe("free");
    expect(effectiveTier({ tier: "free", proUntil: future })).toBe("free");
    expect(effectiveTier(undefined)).toBe("free");
  });
});

describe("plan configuration", () => {
  it("sends unlimited as null, because Infinity cannot travel as JSON", () => {
    expect(publicLimits(PLANS.pro.limits).transactionsPerMonth).toBeNull();
    expect(publicLimits(PLANS.free.limits).transactionsPerMonth).toBe(100);
    expect(JSON.parse(JSON.stringify(publicLimits(PLANS.pro.limits)))).toEqual(publicLimits(PLANS.pro.limits));
  });

  it("prices the year below twelve months, in whole paisa", () => {
    const monthly = PRO_PRICES.find((p) => p.id === "monthly");
    const yearly = PRO_PRICES.find((p) => p.id === "yearly");
    expect(monthly).toMatchObject({ days: 30, pricePaisa: 19_900 });
    expect(yearly).toMatchObject({ days: 365, pricePaisa: 199_900 });
    expect(yearly.pricePaisa).toBeLessThan(monthly.pricePaisa * 12);
    for (const p of PRO_PRICES) expect(Number.isInteger(p.pricePaisa)).toBe(true);
  });

  it("gives Pro at least the limits of Free", () => {
    for (const key of Object.keys(PLANS.free.limits)) {
      expect(PLANS.pro.limits[key]).toBeGreaterThanOrEqual(PLANS.free.limits[key]);
    }
  });
});

describe("recurring schedule", () => {
  it("moves weekly rules by 7 days", () => {
    const d = dateOnlyToNpt("2026-12-15");
    expect(advance({ frequency: "weekly" }, d).getTime() - d.getTime()).toBe(7 * 86_400_000);
  });

  it("keeps monthly rules on their day, using the last day of short months", () => {
    const rule = { frequency: "monthly", dayOfMonth: 31 };
    expect(advance(rule, dateOnlyToNpt("2027-01-31")).toISOString()).toBe("2027-02-27T18:15:00.000Z");
  });
});