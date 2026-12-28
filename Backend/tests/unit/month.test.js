import { describe, expect, it } from "vitest";
import {
  addDaysToDateString, addMonths, currentMonth, dateOnlyToNpt, dayOfMonthNpt,
  daysInMonth, monthRange, nextMonthly, todayNptString, weekdayOf,
} from "../../src/utils/month.js";

describe("Nepal-time months", () => {
  it("puts 00:45 on 1 January in the new month, and 23:45 on 31 December in the old one", () => {
    expect(currentMonth(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01");
    expect(currentMonth(new Date("2026-12-31T18:00:00Z"))).toBe("2026-12");
  });

  it("starts a month at 18:15 UTC on the day before", () => {
    const { start, end } = monthRange("2026-12");
    expect(start.toISOString()).toBe("2026-11-30T18:15:00.000Z");
    expect(end.toISOString()).toBe("2026-12-31T18:15:00.000Z");
    expect(monthRange("2026-02").end.toISOString()).toBe("2026-02-28T18:15:00.000Z");
  });

  it("adds months across year boundaries", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-03", -3)).toBe("2025-12");
  });

  it("knows month lengths, including leap years", () => {
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2027-02")).toBe(28);
    expect(daysInMonth("2026-04")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
  });

  it("reads the day of the month in Nepal time", () => {
    expect(dayOfMonthNpt(new Date("2026-12-31T19:00:00Z"))).toBe(1);
    expect(dayOfMonthNpt(new Date("2026-12-31T18:00:00Z"))).toBe(31);
  });

  it("works with plain date strings", () => {
    expect(todayNptString(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(addDaysToDateString("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDateString("2028-03-01", -1)).toBe("2028-02-29");
    expect(weekdayOf("2026-12-25")).toBe(5); // a Friday
    expect(dateOnlyToNpt("2026-12-15").toISOString()).toBe("2026-12-14T18:15:00.000Z");
  });

  it("moves a monthly date to the last day of shorter months", () => {
    const feb = nextMonthly(dateOnlyToNpt("2027-01-31"), 31);
    expect(feb.toISOString()).toBe("2027-02-27T18:15:00.000Z"); // 28 February, 00:00 Nepal time
    expect(nextMonthly(feb, 31).toISOString()).toBe("2027-03-30T18:15:00.000Z"); // and back to the 31st
    expect(nextMonthly(dateOnlyToNpt("2026-12-15"), 15).toISOString()).toBe("2027-01-14T18:15:00.000Z");
  });
});