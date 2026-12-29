import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { currentMonth, monthRange, addMonths, daysInMonth, dayOfMonthNpt, NPT_TZ } from "../../utils/month.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { projectMonth } from "./forecast.logic.js";

export async function getForecast(userId, month = currentMonth()) {
  if (month !== currentMonth()) {
    throw new AppError("Forecast is only available for the current month", 400);
  }
  const user = new mongoose.Types.ObjectId(userId);
  const previous = [1, 2, 3].map((n) => addMonths(month, -n));
  const rangeStart = monthRange(previous[2]).start;
  const { end } = monthRange(month);

  // One query: expense totals per month per category, in Nepal time
  const rows = await Transaction.aggregate([
    { $match: { user, type: "expense", date: { $gte: rangeStart, $lt: end } } },
    {
      $group: {
        _id: {
          month: { $dateToString: { format: "%Y-%m", date: "$date", timezone: NPT_TZ } },
          category: "$category",
        },
        total: { $sum: "$amountPaisa" },
      },
    },
  ]);

  const totalByMonth = new Map(); // "2026-11" -> paisa
  const byCategory = new Map(); // categoryId -> Map("2026-11" -> paisa)
  for (const r of rows) {
    const cid = r._id.category.toString();
    totalByMonth.set(r._id.month, (totalByMonth.get(r._id.month) ?? 0) + r.total);
    if (!byCategory.has(cid)) byCategory.set(cid, new Map());
    byCategory.get(cid).set(r._id.month, r.total);
  }
  const historyOf = (map) => previous.map((m) => map.get(m) ?? 0).filter((v) => v > 0);

  const dim = daysInMonth(month);
  const day = dayOfMonthNpt();
  const spent = totalByMonth.get(month) ?? 0;

  const budgets = await Budget.find({ user: userId }).populate("category", "name color").lean();

  return {
    month,
    daysElapsed: day,
    daysInMonth: dim,
    total: {
      spentPaisa: spent,
      ...projectMonth({ spentPaisa: spent, dayOfMonth: day, daysInMonth: dim, historyTotals: historyOf(totalByMonth) }),
    },
    budgets: budgets.map((b) => {
      const catMap = byCategory.get(b.category._id.toString()) ?? new Map();
      const catSpent = catMap.get(month) ?? 0;
      const p = projectMonth({ spentPaisa: catSpent, dayOfMonth: day, daysInMonth: dim, historyTotals: historyOf(catMap) });
      return {
        category: { id: b.category._id.toString(), name: b.category.name, color: b.category.color },
        budgetPaisa: b.amountPaisa,
        spentPaisa: catSpent,
        projectedPaisa: p.projectedPaisa,
        confidence: p.confidence,
        projectedPercent: Math.round((p.projectedPaisa * 100) / b.amountPaisa),
        willExceed: p.projectedPaisa > b.amountPaisa,
      };
    }),
  };
}