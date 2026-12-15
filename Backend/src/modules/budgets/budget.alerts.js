import { currentMonth, monthRange } from "../../utils/month.js";
import { formatRs } from "../../utils/money.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Category } from "../categories/category.model.js";
import { notify } from "../notifications/notification.service.js";
import { Budget } from "./budget.model.js";
import { THRESHOLDS, percentUsed } from "./budget.logic.js";

export async function checkBudgetAlerts({ userId, categoryId, type, date }) {
  if (type !== "expense") return;

  const month = currentMonth(date);
  if (month !== currentMonth()) return; // never alert about past or future months

  const budget = await Budget.findOne({ user: userId, category: categoryId });
  if (!budget) return;

  const { start, end } = monthRange(month);
  const [row] = await Transaction.aggregate([
    { $match: { user: userId, category: categoryId, type: "expense", date: { $gte: start, $lt: end } } },
    { $group: { _id: null, total: { $sum: "$amountPaisa" } } },
  ]);
  const spent = row?.total ?? 0;

  // Highest threshold reached (100 beats 80), integer math only
  const threshold = [...THRESHOLDS].reverse().find((t) => spent * 100 >= budget.amountPaisa * t);
  if (!threshold) return;

  const cat = await Category.findById(categoryId).lean();
  const name = cat?.name ?? "a category";
  const exceeded = threshold === 100;

  await notify(userId, {
    type: exceeded ? "budget_exceeded" : "budget_warning",
    title: exceeded ? `Budget exceeded: ${name}` : `Budget warning: ${name}`,
    message:
      `You've used ${percentUsed(spent, budget.amountPaisa)}% of your ${name} budget for ${month} ` +
      `(${formatRs(spent)} of ${formatRs(budget.amountPaisa)}).`,
    data: { categoryId: categoryId.toString(), month, threshold },
    dedupeKey: `budget:${categoryId}:${month}:${threshold}`,
    email: true,
  });
}