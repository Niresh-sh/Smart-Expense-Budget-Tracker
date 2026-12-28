import bcrypt from "bcryptjs";
import request from "supertest";
import { User } from "../../src/modules/users/user.model.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { Transaction } from "../../src/modules/transactions/transaction.model.js";

export const PASSWORD = "Test#Pass123";
const hashPromise = bcrypt.hash(PASSWORD, 4); // cost 4: tests must be fast. Production uses 12.
let counter = 0;

export async function createUser(extra = {}) {
  counter++;
  return User.create({
    name: `Test User ${counter}`,
    email: `user${counter}-${Date.now()}@example.com`,
    passwordHash: await hashPromise,
    emailVerified: true,
    preferences: { emailNotifications: false },
    ...extra,
  });
}

export const cookieFrom = (res) =>
  (res.headers["set-cookie"] ?? []).find((c) => c.startsWith("refreshToken="))?.split(";")[0];

export async function loginAs(app, user, password = PASSWORD) {
  const res = await request(app).post("/api/v1/auth/login").send({ email: user.email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${res.text}`);
  return { user, token: res.body.accessToken, cookie: cookieFrom(res) };
}

export const auth = (session) => ({ Authorization: `Bearer ${session.token}` });

export async function seedCategories() {
  const make = (name, type) =>
    Category.findOneAndUpdate({ user: null, name, type }, { $setOnInsert: { color: "#64748b" } }, { upsert: true, returnDocument: "after" });
  return {
    food: await make("Food & Dining", "expense"),
    transport: await make("Transport", "expense"),
    rent: await make("Rent & Housing", "expense"),
    salary: await make("Salary", "income"),
  };
}

export const insertTx = (user, category, over = {}) =>
  Transaction.create({
    user: user._id, type: "expense", amountPaisa: 10_000, category: category._id,
    description: "seed", date: new Date(), ...over,
  });

export const fillTransactions = (user, category, count, dateIso) =>
  Transaction.insertMany(
    Array.from({ length: count }, (_, i) => ({
      user: user._id, type: "expense", amountPaisa: 1_000, category: category._id,
      description: `bulk ${i}`, date: new Date(dateIso),
    })),
  );

export const makePro = (user, days = 365) =>
  User.updateOne({ _id: user._id }, { "plan.tier": "pro", "plan.proUntil": new Date(Date.now() + days * 86_400_000) });

export const daysLeft = async (user) => {
  const u = await User.findById(user._id);
  return u.plan.proUntil ? Math.round((u.plan.proUntil - Date.now()) / 86_400_000) : null;
};