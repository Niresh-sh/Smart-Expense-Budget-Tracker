import { AppError } from "../../utils/AppError.js";
import { nptParts, todayNpt } from "../../utils/month.js";
import { assertCategoryUsable } from "../transactions/transaction.service.js";
import { RecurringRule } from "./recurring.model.js";
import { advance } from "./recurring.logic.js";

const MAX_RULES = 30;
const populateCat = ["category", "name color"];

export async function createRule(userId, data) {
  if ((await RecurringRule.countDocuments({ user: userId })) >= MAX_RULES) {
    throw new AppError(`Limit of ${MAX_RULES} recurring rules reached`, 400);
  }
  await assertCategoryUsable(userId, data.category, data.type);
  if (data.startDate < todayNpt()) {
    // A past start would make the worker create a pile of back-dated records
    throw new AppError("Start date cannot be in the past", 400);
  }
  const rule = await RecurringRule.create({
    ...data,
    user: userId,
    dayOfMonth: data.frequency === "monthly" ? nptParts(data.startDate).d : null,
    nextRunAt: data.startDate,
  });
  return rule.populate(...populateCat);
}

export const listRules = (userId) =>
  RecurringRule.find({ user: userId }).populate(...populateCat).sort({ createdAt: -1 }).lean();

export async function updateRule(userId, id, data) {
  const rule = await RecurringRule.findOne({ _id: id, user: userId });
  if (!rule) throw new AppError("Recurring rule not found", 404);

  if (data.category) await assertCategoryUsable(userId, data.category, rule.type);
  if (data.endDate && data.endDate < rule.startDate) {
    throw new AppError("End date must be on or after the start date", 400);
  }

  // Reactivating: skip anything missed while paused, resume from today onward
  if (data.active === true && !rule.active) {
    let next = rule.nextRunAt;
    const today = todayNpt();
    while (next < today) next = advance(rule, next);
    if ((data.endDate ?? rule.endDate) && next > (data.endDate ?? rule.endDate)) {
      throw new AppError("This rule has ended", 400);
    }
    rule.nextRunAt = next;
  }

  Object.assign(rule, data);
  await rule.save();
  return rule.populate(...populateCat);
}

export async function deleteRule(userId, id) {
  const res = await RecurringRule.deleteOne({ _id: id, user: userId });
  if (res.deletedCount === 0) throw new AppError("Recurring rule not found", 404);
}