import mongoose from "mongoose";
import { logger } from "../config/logger.js";
import { addMonths, currentMonth, dayOfMonthNpt } from "../utils/month.js";
import { User } from "../modules/users/user.model.js";
import { Insight } from "../modules/ai/insight.model.js";
import { generateInsight } from "../modules/ai/insight.service.js";
import { notify } from "../modules/notifications/notification.service.js";

const label = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
};

// Runs daily but only acts in the first week of a month, so a missed day is caught up.
// force is for manual testing.
export async function runInsightsJob({ force = false, now = new Date() } = {}) {
  if (!force && dayOfMonthNpt(now) > 7) return { skipped: "outside the first week of the month" };

  const period = addMonths(currentMonth(now), -1);
  const users = await User.find({
    status: "active",
    emailVerified: true,
    "plan.tier": "pro",
    "plan.proUntil": mongoose.trusted({ $gt: now }),
  })
    .select("_id")
    .limit(500)
    .lean();

  const stats = { period, created: 0, skipped: 0, errors: 0 };
  for (const u of users) {
    try {
      if (await Insight.exists({ user: u._id, period })) {
        stats.skipped++;
        continue;
      }
      await generateInsight(u._id.toString(), period);
      await notify(u._id, {
        type: "insight",
        title: "Your monthly insight is ready",
        message: `Your summary for ${label(period)} is ready on your dashboard.`,
        data: { period },
        dedupeKey: `insight:${period}`,
        email: true,
      });
      stats.created++;
    } catch (err) {
      if (err.status === 400) stats.skipped++; // no transactions that month
      else {
        stats.errors++;
        logger.warn({ code: err.code, message: err.message }, "Scheduled insight failed");
      }
    }
  }

  logger.info(stats, "Insights job finished");
  return stats;
}