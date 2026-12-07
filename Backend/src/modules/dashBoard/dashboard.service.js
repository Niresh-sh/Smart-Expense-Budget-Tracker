import mongoose from "mongoose";
import { currentMonth, monthRange, addMonths, NPT_TZ } from "../../utils/month.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Category } from "../categories/category.model.js";
import { getBudgetStatus } from "../budgets/budget.service.js";

export async function getDashboard(userId, month = currentMonth(), trendMonths = 6) {
  // Aggregations don't cast strings to ObjectIds, so we convert once here
  const user = new mongoose.Types.ObjectId(userId);
  const { start, end } = monthRange(month);
  const trendStartMonth = addMonths(month, -(trendMonths - 1));
  const trendStart = monthRange(trendStartMonth).start;

  const [totals, breakdownRows, trendRows, recent, budgetStatus] = await Promise.all([
    // 1. Income and expense totals for the month
    Transaction.aggregate([
      { $match: { user, date: { $gte: start, $lt: end } } },
      { $group: { _id: "$type", total: { $sum: "$amountPaisa" }, count: { $sum: 1 } } },
    ]),

    // 2. Expenses per category for the month
    Transaction.aggregate([
      { $match: { user, type: "expense", date: { $gte: start, $lt: end } } },
      { $group: { _id: "$category", totalPaisa: { $sum: "$amountPaisa" }, count: { $sum: 1 } } },
      { $sort: { totalPaisa: -1 } },
    ]),

    // 3. Per-month totals for the trend chart, grouped in Nepal time
    Transaction.aggregate([
      { $match: { user, date: { $gte: trendStart, $lt: end } } },
      {
        $group: {
          _id: {
            month: { $dateToString: { format: "%Y-%m", date: "$date", timezone: NPT_TZ } },
            type: "$type",
          },
          total: { $sum: "$amountPaisa" },
        },
      },
    ]),

    // 4. Latest records in the month
    Transaction.find({ user, date: mongoose.trusted({ $gte: start, $lt: end }) })
      .sort({ date: -1, _id: -1 })
      .limit(5)
      .populate("category", "name color")
      .lean(),

    // 5. Budgets (reuses the 4b logic)
    getBudgetStatus(userId, month),
  ]);

  // ---- summary ----
  const pick = (type) => totals.find((t) => t._id === type);
  const incomePaisa = pick("income")?.total ?? 0;
  const expensePaisa = pick("expense")?.total ?? 0;

  // ---- trend: one row per month, gaps filled with zeros ----
  const trendMap = new Map();
  for (const r of trendRows) {
    const row = trendMap.get(r._id.month) ?? { incomePaisa: 0, expensePaisa: 0 };
    if (r._id.type === "income") row.incomePaisa = r.total;
    if (r._id.type === "expense") row.expensePaisa = r.total;
    trendMap.set(r._id.month, row);
  }
  const monthlyTrend = Array.from({ length: trendMonths }, (_, i) => {
    const m = addMonths(trendStartMonth, i);
    return { month: m, incomePaisa: 0, expensePaisa: 0, ...trendMap.get(m) };
  });

  // ---- change vs. previous month (null when there is nothing to compare) ----
  const prevExpense = trendMap.get(addMonths(month, -1))?.expensePaisa ?? 0;
  const expenseChangePercent =
    prevExpense > 0 ? Math.round(((expensePaisa - prevExpense) * 100) / prevExpense) : null;

  // ---- category breakdown with names and colors ----
  const cats = await Category.find({
    _id: mongoose.trusted({ $in: breakdownRows.map((r) => r._id) }),
  }).lean();
  const catById = new Map(cats.map((c) => [c._id.toString(), c]));
  const categoryBreakdown = breakdownRows.map((r) => {
    const c = catById.get(r._id.toString());
    return {
      category: { id: r._id.toString(), name: c?.name ?? "Unknown", color: c?.color ?? "#64748b" },
      totalPaisa: r.totalPaisa,
      count: r.count,
      percent: expensePaisa ? Math.round((r.totalPaisa * 1000) / expensePaisa) / 10 : 0,
    };
  });

  return {
    month,
    summary: {
      incomePaisa,
      expensePaisa,
      balancePaisa: incomePaisa - expensePaisa, // can be negative
      transactionCount: (pick("income")?.count ?? 0) + (pick("expense")?.count ?? 0),
      previousExpensePaisa: prevExpense,
      expenseChangePercent,
    },
    categoryBreakdown,
    monthlyTrend,
    recentTransactions: recent.map((t) => ({
      id: t._id.toString(),
      type: t.type,
      amountPaisa: t.amountPaisa,
      description: t.description,
      date: t.date,
      category: t.category && { id: t.category._id.toString(), name: t.category.name, color: t.category.color },
    })),
    budgetAlerts: budgetStatus.items.filter((i) => i.level !== "ok"),
  };
}