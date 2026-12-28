import { afterEach, describe, expect, it, vi } from "vitest";
import { daysUntil, addDays, addMonths, currentMonth, displayDate, monthLabel, nptStart, shortMonth, timeAgo, toDateInput } from "./dates.js";

afterEach(() => vi.useRealTimers());

describe("dates in Nepal time", () => {
  it("puts 00:45 on 1 January in the new year, whatever the computer's timezone", () => {
    expect(toDateInput(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(toDateInput(new Date("2026-12-31T18:00:00Z"))).toBe("2026-12-31");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T19:00:00Z"));
    expect(currentMonth()).toBe("2027-01");
  });

  it("builds the instant the API expects", () => {
    expect(nptStart("2026-12-14")).toBe("2026-12-14T00:00:00+05:45");
  });

  it("does calendar arithmetic on plain date strings", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("labels months and days for people", () => {
    expect(monthLabel("2026-12")).toBe("December 2026");
    expect(shortMonth("2026-12")).toBe("Dec");
    expect(displayDate("2026-12-31T19:00:00Z")).toBe("1 Jan 2027");
  });

  it("says how long ago something was", () => {
    vi.useFakeTimers();
    const now = new Date("2026-12-28T12:00:00Z");
    vi.setSystemTime(now);
    const ago = (ms) => timeAgo(new Date(now.getTime() - ms));
    expect(ago(30_000)).toBe("just now");
    expect(ago(5 * 60_000)).toBe("5 min ago");
    expect(ago(3 * 3_600_000)).toBe("3 h ago");
    expect(ago(2 * 86_400_000)).toBe("2 d ago");
    expect(ago(40 * 86_400_000)).toBe(displayDate(new Date(now.getTime() - 40 * 86_400_000)));
  });

    it("counts the days until a date, rounding up", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
    expect(daysUntil("2026-12-29T11:00:00Z")).toBe(1);
    expect(daysUntil("2026-12-31T12:00:00Z")).toBe(3);
    expect(daysUntil("2026-12-28T11:00:00Z")).toBe(0);
        expect(daysUntil("2026-12-20T12:00:00Z")).toBe(0); // a date in the past never goes negative
  });
});