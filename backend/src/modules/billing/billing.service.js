import mongoose from "mongoose";
import { PLANS, PRO_PRICES, publicLimits } from "../../config/plans.js";
import { currentMonth, monthRange, todayNptString } from "../../utils/month.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { RecurringRule } from "../recurring/recurring.model.js";
import { Usage } from "./usage.model.js";
import { getPlan } from "./plan.service.js";
import { env } from "../../config/env.js";

export function listPlans() {
  return [
    { id: "free", name: PLANS.free.name, limits: publicLimits(PLANS.free.limits) },
    {
      id: "pro",
      name: PLANS.pro.name,
      limits: publicLimits(PLANS.pro.limits),
      prices: PRO_PRICES,
      testMode: env.KHALTI_ENV === "sandbox", // the app shows a notice while payments are only simulated
    },
  ];
}

export async function getSubscription(userId) {
  const plan = await getPlan(userId);
  const month = currentMonth();
  const { start, end } = monthRange(month);

  const [transactions, budgets, rules, aiParse, insight] = await Promise.all([
    Transaction.countDocuments({
      user: userId,
      date: mongoose.trusted({ $gte: start, $lt: end }),
    }),
    Budget.countDocuments({ user: userId }),
    RecurringRule.countDocuments({ user: userId }),
    Usage.findOne({
      user: userId,
      metric: "ai_parse",
      period: todayNptString(),
    }).lean(),
    Usage.findOne({ user: userId, metric: "insight", period: month }).lean(),
  ]);

  return {
    tier: plan.tier,
    name: plan.name,
    proUntil: plan.proUntil,
    limits: publicLimits(plan.limits),
    usage: {
      transactionsPerMonth: transactions,
      budgets,
      recurringRules: rules,
      aiParsesPerDay: aiParse?.count ?? 0,
      insightsPerMonth: insight?.count ?? 0,
    },
  };
}
