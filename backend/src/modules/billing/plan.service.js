import mongoose from "mongoose";
import { PLANS } from "../../config/plans.js";
import { AppError } from "../../utils/AppError.js";
import { currentMonth, monthRange } from "../../utils/month.js";
import { User } from "../users/user.model.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { RecurringRule } from "../recurring/recurring.model.js";
import { Usage } from "./usage.model.js";
import { effectiveTier } from "./tier.js";

export async function getPlan(userId) {
  const user = await User.findById(userId).select("plan");
  const tier = effectiveTier(user?.plan);
  return {
    tier,
    name: PLANS[tier].name,
    limits: PLANS[tier].limits,
    proUntil: tier === "pro" ? user.plan.proUntil : null,
  };
}

const limitError = (plan, limit, what) =>
  new AppError(
    `The ${plan.name} plan allows ${limit} ${what}.${plan.tier === "free" ? " Upgrade to Pro for more." : ""}`,
    403,
    "PLAN_LIMIT",
  );

export async function assertCanAddTransaction(userId, date) {
  const plan = await getPlan(userId);
  const limit = plan.limits.transactionsPerMonth;
  if (!Number.isFinite(limit)) return;

  const { start, end } = monthRange(currentMonth(date)); // the month the transaction belongs to, in Nepal time
  const count = await Transaction.countDocuments({ user: userId, date: mongoose.trusted({ $gte: start, $lt: end }) });
  if (count >= limit) throw limitError(plan, limit, "transactions per month");
}

export async function assertCanAddBudget(userId) {
  const plan = await getPlan(userId);
  const limit = plan.limits.budgets;
  if (Number.isFinite(limit) && (await Budget.countDocuments({ user: userId })) >= limit) {
    throw limitError(plan, limit, "budgets");
  }
}

export async function assertCanAddRule(userId) {
  const plan = await getPlan(userId);
  const limit = plan.limits.recurringRules;
  if (Number.isFinite(limit) && (await RecurringRule.countDocuments({ user: userId })) >= limit) {
    throw limitError(plan, limit, "recurring rules");
  }
}

// Atomic reserve of one unit. Returns false when the limit is already reached.
// With a limit, the filter only matches while count < limit. When it does not match,
// the upsert tries to insert a duplicate key, and that error means "limit reached".
export async function consumeUsage(userId, metric, period, limit) {
  const filter = { user: userId, metric, period };
  if (Number.isFinite(limit)) filter.count = mongoose.trusted({ $lt: limit });

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await Usage.findOneAndUpdate(filter, { $inc: { count: 1 } }, { upsert: true });
      return true;
    } catch (err) {
      if (err.code !== 11000) throw err;
      // Either the limit is reached, or two first requests raced to create the row: retry
    }
  }
  return false;
}

export const refundUsage = (userId, metric, period) =>
  Usage.updateOne(
    { user: userId, metric, period, count: mongoose.trusted({ $gt: 0 }) },
    { $inc: { count: -1 } },
  );