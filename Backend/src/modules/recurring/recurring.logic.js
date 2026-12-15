import { nextMonthly } from "../../utils/month.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000; // Nepal has no daylight saving, so 7 days is exact

export const advance = (rule, date) =>
  rule.frequency === "weekly" ? new Date(date.getTime() + WEEK_MS) : nextMonthly(date, rule.dayOfMonth);