import mongoose from "mongoose";
import { User } from "../modules/users/user.model.js";
import { notify } from "../modules/notifications/notification.service.js";
import { logger } from "../config/logger.js";

const DAY = 24 * 60 * 60 * 1000;
const fmt = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kathmandu" });

export async function runPlanJob({ now = new Date() } = {}) {
  const stats = { reminded: 0, ended: 0 };

  // 1. Pro ends within 3 days: one reminder per end date
  const expiring = await User.find({
    status: "active",
    "plan.tier": "pro",
    "plan.proUntil": mongoose.trusted({ $gt: now, $lte: new Date(now.getTime() + 3 * DAY) }),
  })
    .select("plan")
    .limit(500)
    .lean();

  for (const u of expiring) {
    const until = u.plan.proUntil;
    const sent = await notify(u._id, {
      type: "subscription",
      title: "Your Pro plan ends soon",
      message: `Your Pro plan ends on ${fmt(until)}. Extend it from the Plan page to keep unlimited access.`,
      dedupeKey: `pro-expiring:${until.toISOString()}`, // a new end date means a new reminder is allowed
      email: true,
    });
    if (sent) stats.reminded++;
  }

  // 2. Pro already ended: move to free
  const expired = await User.find({ "plan.tier": "pro", "plan.proUntil": mongoose.trusted({ $lte: now }) })
    .select("plan")
    .limit(500)
    .lean();

  for (const u of expired) {
    const until = u.plan.proUntil;
    // Only downgrade while the end date is still the one we read. A payment that landed
    // a moment ago changed it, and must win.
    const res = await User.updateOne({ _id: u._id, "plan.tier": "pro", "plan.proUntil": until }, { "plan.tier": "free" });
    if (res.modifiedCount !== 1) continue;
    await notify(u._id, {
      type: "subscription",
      title: "Your Pro plan has ended",
      message: "You are back on the Free plan. Your data is safe, but Free plan limits now apply to new entries. You can extend Pro any time from the Plan page.",
      dedupeKey: `pro-ended:${until.toISOString()}`,
      email: true,
    });
    stats.ended++;
  }

  // 3. Tidy: Pro with no end date can't be real (the app already treats it as Free)
  await User.updateMany({ "plan.tier": "pro", "plan.proUntil": null }, { "plan.tier": "free" });

  logger.info(stats, "Plan job finished");
  return stats;
}