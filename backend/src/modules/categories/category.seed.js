import { Category } from "./category.model.js";

export const DEFAULT_CATEGORIES = [
  ["expense", "Food & Dining", "#ef4444"],
  ["expense", "Transport", "#f59e0b"],
  ["expense", "Rent & Housing", "#8b5cf6"],
  ["expense", "Utilities", "#06b6d4"],
  ["expense", "Shopping", "#ec4899"],
  ["expense", "Health", "#10b981"],
  ["expense", "Education", "#3b82f6"],
  ["expense", "Entertainment", "#f97316"],
  ["expense", "Subscriptions", "#6366f1"],
  ["expense", "Other", "#64748b"],
  ["income", "Salary", "#22c55e"],
  ["income", "Freelance", "#14b8a6"],
  ["income", "Business", "#0ea5e9"],
  ["income", "Gift", "#d946ef"],
  ["income", "Other Income", "#64748b"],
];

// Safe to run on every start: it only adds what is missing
export async function seedSystemCategories() {
  for (const [type, name, color] of DEFAULT_CATEGORIES) {
    try {
      await Category.updateOne({ user: null, name, type }, { $setOnInsert: { color } }, { upsert: true });
    } catch (err) {
      if (err.code !== 11000) throw err; // two servers starting at once: the other one created it
    }
  }
  return DEFAULT_CATEGORIES.length;
}