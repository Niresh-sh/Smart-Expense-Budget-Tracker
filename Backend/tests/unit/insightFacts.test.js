import { describe, expect, it } from "vitest";
import { buildFacts, isGrounded, templateNarrative } from "../../src/modules/ai/insight.facts.js";

const stats = {
  income: 5_000_000,
  expense: 2_000_000,
  prevExpense: 1_600_000,
  transactionCount: 12,
  categories: [
    { name: "Food & Dining", totalPaisa: 1_200_000, previousPaisa: 1_000_000 },
    { name: "Transport", totalPaisa: 800_000, previousPaisa: 600_000 },
  ],
  budgets: [{ category: { name: "Food & Dining" }, spentPaisa: 1_200_000, budgetPaisa: 1_000_000, percentUsed: 120, level: "exceeded" }],
  unusual: 1,
};

describe("insight facts", () => {
  const facts = buildFacts(stats, "2026-12", false);

  it("turns paisa into formatted rupees and rounded percentages", () => {
    expect(facts.month).toBe("December 2026");
    expect(facts.income).toBe("Rs 50,000");
    expect(facts.expenses).toBe("Rs 20,000");
    expect(facts.balance).toEqual({ kind: "saved", amount: "Rs 30,000" });
    expect(facts.savingsRatePercent).toBe(60);
    expect(facts.expenseChangeVsPreviousMonthPercent).toBe(25);
    expect(facts.topCategories[0]).toMatchObject({ name: "Food & Dining", amount: "Rs 12,000", percentOfExpenses: 60, changeVsPreviousMonthPercent: 20 });
  });

  it("reports overspending and has no percentage change without a previous month", () => {
    const f = buildFacts({ ...stats, income: 1_000_000, prevExpense: 0 }, "2026-12", true);
    expect(f.balance.kind).toBe("overspent");
    expect(f.expenseChangeVsPreviousMonthPercent).toBeNull();
    expect(f.partialMonth).toBe(true);
  });

  it("cleans category names", () => {
    const f = buildFacts({ ...stats, categories: [{ name: "Evil\nname " + "x".repeat(100), totalPaisa: 1_000, previousPaisa: 0 }] }, "2026-12", false);
    expect(f.topCategories[0].name).not.toMatch(/[\n\r]/);
    expect(f.topCategories[0].name.length).toBeLessThanOrEqual(40);
  });

  it("writes a plain summary from the facts alone", () => {
    const text = templateNarrative(facts);
    expect(text).toContain("In December 2026, you spent Rs 20,000 and earned Rs 50,000.");
    expect(text).toContain("25% higher");
    expect(text).toContain("went over budget in Food & Dining");
    expect(text).toContain("kept Rs 30,000");
    expect(templateNarrative(buildFacts(stats, "2026-12", true))).toContain("So far in December 2026");
  });
});

describe("number grounding", () => {
  const f = { month: "December 2026", expenses: "Rs 12,400", percent: 29 };

  it("accepts numbers that exist in the facts", () => {
    expect(isGrounded("You spent Rs 12,400 in December 2026, about 29% of income.", f)).toBe(true);
  });

  it("accepts small counts", () => {
    expect(isGrounded("Spending came from 3 categories.", f)).toBe(true);
  });

  it("rejects invented numbers", () => {
    expect(isGrounded("You spent Rs 15,000.", f)).toBe(false);
    expect(isGrounded("That is 2.5 times more.", f)).toBe(false);
    expect(isGrounded("You saved Rs 99999.", f)).toBe(false);
  });
});