import { describe, expect, it } from "vitest";
import { countAmounts, extractDate, parseWithRules } from "../../src/modules/ai/parse.rules.js";

const cat = (name, type, user = null) => ({ _id: `id-${name}`, name, type, user });
const categories = [
  cat("Food & Dining", "expense"), cat("Transport", "expense"), cat("Rent & Housing", "expense"),
  cat("Shopping", "expense"), cat("Other", "expense"), cat("Salary", "income"), cat("Other Income", "income"),
  cat("Pets", "expense", "user-1"),
];
const TODAY = "2026-12-22"; // a Tuesday
const parse = (text) => parseWithRules(text, categories, TODAY);

describe("quick-add rule parser", () => {
  it("reads an expense with a relative date", () => {
    const r = parse("spent 450 on lunch yesterday");
    expect(r).toMatchObject({ type: "expense", amountPaisa: 45_000, date: "2026-12-21", description: "Lunch" });
    expect(r.category.name).toBe("Food & Dining");
    expect(r.warnings).toEqual([]);
  });

  it("reads income", () => {
    const r = parse("Got salary 80,000 today");
    expect(r).toMatchObject({ type: "income", amountPaisa: 8_000_000, date: TODAY });
    expect(r.category.name).toBe("Salary");
  });

  it("understands k, lakh and currency words", () => {
    expect(parse("paid rent Rs 15k 3 days ago")).toMatchObject({ amountPaisa: 1_500_000, date: "2026-12-19" });
    expect(parse("taxi 250").category.name).toBe("Transport");
    expect(parse("bought a bike 2 lakh").amountPaisa).toBe(20_000_000);
    expect(parse("spent 1,200.50 on bread and butter").amountPaisa).toBe(120_050);
  });

  it("matches the user's own categories first", () => {
    const r = parse("pets vet 800");
    expect(r.category.name).toBe("Pets");
    expect(r.description).toBe("Pets vet");
  });

  it("warns when the category is a guess", () => {
    const r = parse("bought something for 5k");
    expect(r.category.name).toBe("Other");
    expect(r.warnings.join(" ")).toMatch(/category/i);
  });

  it("refuses text without an amount", () => {
    expect(() => parse("hello there")).toThrow(/amount/i);
  });

  it("falls back to today, with a warning, for unusable dates", () => {
    for (const text of ["gift 2000 on 2030-01-01", "gift 2000 on 2026-13-45", "gift 2000 on 2019-01-01"]) {
      const r = parse(text);
      expect(r.date).toBe(TODAY);
      expect(r.warnings.join(" ")).toMatch(/date/i);
    }
  });

  it("resolves weekdays to the most recent past day", () => {
    expect(extractDate("lunch 500 last monday", TODAY).date).toBe("2026-12-21");
    expect(extractDate("lunch 500 on tuesday", TODAY).date).toBe("2026-12-15"); // a full week back, never today
    expect(extractDate("lunch 500 day before yesterday", TODAY).date).toBe("2026-12-20");
  });

  it("counts amounts so sentences with several can be refused", () => {
    const count = (t) => countAmounts(extractDate(t, TODAY).rest);
    expect(count("lunch 500")).toBe(1);
    expect(count("shopping 3000 and lunch 500")).toBe(2);
    expect(count("Rs 15k rent")).toBe(1);
    expect(count("paid rent Rs 15k 3 days ago")).toBe(1); // the 3 belongs to the date
    expect(count("spent 1,200.50 on bread and butter")).toBe(1);
  });
});