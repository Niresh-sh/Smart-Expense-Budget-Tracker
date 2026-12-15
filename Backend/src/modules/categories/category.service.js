import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { Category } from "./category.model.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { RecurringRule } from "../recurring/recurring.model.js";

const MAX_CUSTOM = 50;

export const listCategories = (userId) =>
  // trusted(): this operator is written by us, so it's safe to skip sanitizeFilter
  Category.find({ user: mongoose.trusted({ $in: [null, userId] }) })
    .sort({ type: 1, name: 1 })
    .lean();

export async function createCategory(userId, data) {
  const count = await Category.countDocuments({ user: userId });
  if (count >= MAX_CUSTOM) throw new AppError(`Limit of ${MAX_CUSTOM} custom categories reached`, 400);
  try {
    return await Category.create({ ...data, user: userId });
  } catch (err) {
    if (err.code === 11000) throw new AppError("A category with that name already exists", 409);
    throw err;
  }
}

export async function updateCategory(userId, id, data) {
  // user: userId means system categories (user = null) can never match
  const cat = await Category.findOne({ _id: id, user: userId });
  if (!cat) throw new AppError("Category not found", 404);
  Object.assign(cat, data);
  try {
    await cat.save();
  } catch (err) {
    if (err.code === 11000) throw new AppError("A category with that name already exists", 409);
    throw err;
  }
  return cat;
}

export async function deleteCategory(userId, id) {
  const cat = await Category.findOne({ _id: id, user: userId });
  if (!cat) throw new AppError("Category not found", 404);

  if (await Transaction.exists({ user: userId, category: cat._id })) {
    throw new AppError("Category is used by transactions. Reassign them first.", 409);
  }
  if (await Budget.exists({ user: userId, category: cat._id })) {
    throw new AppError("Category has a budget. Delete the budget first.", 409);
  }
  if (await RecurringRule.exists({ user: userId, category: cat._id })) {
    throw new AppError("Category is used by a recurring rule. Delete the rule first.", 409);
  }

  await cat.deleteOne(); // last, only after every check has passed
}