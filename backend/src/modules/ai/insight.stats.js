import mongoose from "mongoose";
import { monthRange, addMonths, NPT_TZ } from "../../utils/month.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Category } from "../categories/category.model.js";
import { getBudgetStatus } from "../budgets/budget.service.js";

export async function computeInsightStats(userId, month) {
  const user = new mongoose.Types.ObjectId(userId);
  const prev = addMonths(month, -1);
  const { start: prevStart } = monthRange(prev);
  const { start, end } = monthRange(month);

  // One query for this month and the previous one, grouped in Nepal time
  const rows = await Transaction.aggregate([
    { $match: { user, date: { $gte: prevStart, $lt: end } } },
    {
      $group: {
        _id: {
          month: { $dateToString: { format: "%Y-%m", date: "$date", timezone: "+05:45" } },
          type: "$type",
          category: "$category",
        },
        total: { $sum: "$amountPaisa" },
        count: { $sum: 1 },
      },
    },
  ]);

  let income = 0, expense = 0, prevExpense = 0, transactionCount = 0;
  const current = new Map();
  const before = new Map();
  for (const r of rows) {
    const { month: m, type, category } = r._id;
    if (m === month) {
      transactionCount += r.count;
      if (type === "income") income += r.total;
      else {
        expense += r.total;
        current.set(category.toString(), r.total);
      }
    } else if (m === prev && type === "expense") {
      prevExpense += r.total;
      before.set(category.toString(), r.total);
    }
  }

  const ids = [...current.keys()];
  const cats = ids.length
    ? await Category.find({ _id: mongoose.trusted({ $in: ids }) }).select("name").lean()
    : [];
  const nameOf = new Map(cats.map((c) => [c._id.toString(), c.name]));

  const categories = [...current.entries()]
    .map(([id, total]) => ({ name: nameOf.get(id) ?? "Other", totalPaisa: total, previousPaisa: before.get(id) ?? 0 }))
    .sort((a, b) => b.totalPaisa - a.totalPaisa);

  const [budgetStatus, unusual] = await Promise.all([
    getBudgetStatus(userId, month),
    Transaction.countDocuments({
      user: userId,
      "anomaly.flagged": true,
      date: mongoose.trusted({ $gte: start, $lt: end }),
    }),
  ]);

  return { income, expense, prevExpense, transactionCount, categories, budgets: budgetStatus.items, unusual };
}