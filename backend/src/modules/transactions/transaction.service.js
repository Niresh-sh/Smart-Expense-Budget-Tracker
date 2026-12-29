import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex } from "../../utils/escapeRegex.js";
import { Category } from "../categories/category.model.js";
import { Transaction } from "./transaction.model.js";
import { bus } from "../../events/bus.js";
import { assertCanAddTransaction } from "../billing/plan.service.js";

// A category is usable if it's a system default or belongs to this user,
// and its type matches the transaction's type.
export async function assertCategoryUsable(userId, categoryId, type) {
  // Build the payload BEFORE populate(), while category is still a plain ObjectId

  const cat = await Category.findById(categoryId);
  const allowed = cat && (cat.user === null || cat.user.equals(userId));
  if (!allowed) throw new AppError("Invalid category", 400);
  if (cat.type !== type) throw new AppError(`Category is for ${cat.type}, not ${type}`, 400);
}

function emitChanged(tx) {
  bus.emit("transaction.changed", {
    userId: tx.user,
    categoryId: tx.category,
    type: tx.type,
    date: tx.date,
    transactionId: tx._id,
  });
}

export async function createTransaction(userId, data) {
  await assertCategoryUsable(userId, data.category, data.type);
  const date = data.date ?? new Date();
  await assertCanAddTransaction(userId, date);
  const tx = await Transaction.create({ ...data, date, user: userId });
  emitChanged(tx);
  return tx.populate("category", "name color");

}

export async function listTransactions(userId, q) {
  const filter = { user: userId };
  if (q.type) filter.type = q.type;
  if (q.category) filter.category = q.category;
  if (q.from || q.to) {
    const range = {};
    if (q.from) range.$gte = q.from;
    if (q.to) range.$lt = q.to;
    filter.date = mongoose.trusted(range);
  }
  if (q.search) {
    filter.description = mongoose.trusted({ $regex: escapeRegex(q.search), $options: "i" });
  }

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ [q.sortBy]: q.order === "asc" ? 1 : -1, _id: -1 }) // _id keeps paging stable
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate("category", "name color")
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return { items, page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) };
}

export async function getTransaction(userId, id) {
  const tx = await Transaction.findOne({ _id: id, user: userId }).populate("category", "name color");
  if (!tx) throw new AppError("Transaction not found", 404); // same answer for "not yours"
  return tx;
}

export async function updateTransaction(userId, id, data) {
  const tx = await Transaction.findOne({ _id: id, user: userId });
  if (!tx) throw new AppError("Transaction not found", 404);

  if (data.type || data.category) {
    await assertCategoryUsable(userId, data.category ?? tx.category, data.type ?? tx.type);
  }
  Object.assign(tx, data); // data only contains validated keys
  await tx.save();
  emitChanged(tx);
  return tx.populate("category", "name color");
}

export async function deleteTransaction(userId, id) {
  const res = await Transaction.deleteOne({ _id: id, user: userId });
  if (res.deletedCount === 0) throw new AppError("Transaction not found", 404);
}