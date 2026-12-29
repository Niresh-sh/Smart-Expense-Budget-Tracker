import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { currentMonth, monthRange } from "../../utils/month.js";
import { Category } from "../categories/category.model.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "./budget.model.js";
import { levelFor, percentUsed } from "./budget.logic.js";
import { assertCanAddBudget } from "../billing/plan.service.js";


export async function createBudget(userId, { category, amountPaisa }) {
  const cat = await Category.findById(category);
  const allowed = cat && (cat.user === null || cat.user.equals(userId));
  if (!allowed) throw new AppError("Invalid category", 400);
  if (cat.type !== "expense") throw new AppError("Budgets can only be set on expense categories", 400);
  await assertCanAddBudget(userId);

  try {
    const budget = await Budget.create({ user: userId, category, amountPaisa });
    return budget.populate("category", "name color");
  } catch (err) {
    if (err.code === 11000) throw new AppError("A budget for this category already exists", 409);
    throw err;
  }
}

export const listBudgets = (userId) =>
  Budget.find({ user: userId }).populate("category", "name color").sort({ createdAt: 1 }).lean();

export async function updateBudget(userId, id, { amountPaisa }) {
  const budget = await Budget.findOne({ _id: id, user: userId });
  if (!budget) throw new AppError("Budget not found", 404);
  budget.amountPaisa = amountPaisa;
  await budget.save();
  return budget.populate("category", "name color");
}

export async function deleteBudget(userId, id) {
  const res = await Budget.deleteOne({ _id: id, user: userId });
  if (res.deletedCount === 0) throw new AppError("Budget not found", 404);
}

export async function getBudgetStatus(userId, month = currentMonth()) {
  const budgets = await Budget.find({ user: userId }).populate("category", "name color").lean();
  const { start, end } = monthRange(month);

  // Total spent per category in that month. Aggregation does not cast strings to
  // ObjectIds, so we convert the token's user id ourselves.
  const spentRows = budgets.length
    ? await Transaction.aggregate([
        {
          $match: {
            user: new mongoose.Types.ObjectId(userId),
            type: "expense",
            date: { $gte: start, $lt: end },
            category: { $in: budgets.map((b) => b.category._id) },
          },
        },
        { $group: { _id: "$category", spentPaisa: { $sum: "$amountPaisa" } } },
      ])
    : [];
  const spentByCategory = new Map(spentRows.map((r) => [r._id.toString(), r.spentPaisa]));

  const items = budgets.map((b) => {
    const spentPaisa = spentByCategory.get(b.category._id.toString()) ?? 0;
    return {
      budgetId: b._id.toString(),
      category: { id: b.category._id.toString(), name: b.category.name, color: b.category.color },
      budgetPaisa: b.amountPaisa,
      spentPaisa,
      remainingPaisa: b.amountPaisa - spentPaisa, // negative when over budget
      percentUsed: percentUsed(spentPaisa, b.amountPaisa),
      level: levelFor(spentPaisa, b.amountPaisa),
    };
  });

  return {
    month,
    totals: {
      budgetPaisa: items.reduce((s, i) => s + i.budgetPaisa, 0),
      spentPaisa: items.reduce((s, i) => s + i.spentPaisa, 0),
    },
    items,
  };
}