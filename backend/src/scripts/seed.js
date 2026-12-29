import { connectDB, disconnectDB } from "../config/db.js";
import { Category } from "../modules/categories/category.model.js";

const DEFAULTS = [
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

await connectDB();
for (const [type, name, color] of DEFAULTS) {
  // Upsert: safe to run many times, never creates duplicates
  await Category.updateOne({ user: null, name, type }, { $setOnInsert: { color } }, { upsert: true });
}
console.log(`Seeded ${DEFAULTS.length} system categories`);
await disconnectDB();