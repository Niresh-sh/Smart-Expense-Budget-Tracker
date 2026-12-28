import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { PASSWORD, auth, createUser, insertTx, loginAs, seedCategories } from "../helpers/factories.js";
import { Budget } from "../../src/modules/budgets/budget.model.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Payment } from "../../src/modules/billing/payment.model.js";
import { RecurringRule } from "../../src/modules/recurring/recurring.model.js";
import { Transaction } from "../../src/modules/transactions/transaction.model.js";
import { User } from "../../src/modules/users/user.model.js";

let app, food;
beforeAll(async () => {
  app = await startTestApp();
  await clearDb();
  ({ food } = await seedCategories());
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const stamp = Date.now();

async function populate(u, tag) {
  const cat = await Category.create({ user: u._id, name: `Pets ${tag}`, type: "expense" });
  await insertTx(u, cat, { amountPaisa: 45_000, description: `Lunch ${tag}` });
  await insertTx(u, food, { amountPaisa: 12_500, description: `Taxi ${tag}` });
  await Budget.create({ user: u._id, category: cat._id, amountPaisa: 100_000 });
  await RecurringRule.create({ user: u._id, type: "expense", amountPaisa: 1_000, category: cat._id, description: "Rule", frequency: "monthly", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date() });
  await Notification.create({ user: u._id, type: "system", title: "t", message: "m" });
  await Payment.create({ user: u._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `AC-done-${tag}-${stamp}`, pidx: `acdone${tag}${stamp}`, status: "completed", paidAt: new Date(), grantedAt: new Date() });
  await Payment.create({ user: u._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `AC-pend-${tag}-${stamp}`, pidx: `acpend${tag}${stamp}`, status: "pending" });
}

describe("exporting my data", () => {
  it("downloads everything I own, in paisa and rupees, and nothing else", async () => {
    const mine = await createUser();
    const theirs = await createUser();
    await populate(mine, "mine");
    await populate(theirs, "theirs");
    const s = await loginAs(app, mine);

    const res = await api().get("/api/v1/users/me/export").set(auth(s));
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="smart-tracker-export-/);
    const data = res.body;
    expect(data.profile.email).toBe(mine.email);
    expect(data.transactions).toHaveLength(2);
    expect(data.transactions.find((t) => t.description === "Lunch mine")).toMatchObject({ amountPaisa: 45_000, amount: 450 });
    expect(data.budgets).toHaveLength(1);
    expect(data.payments).toHaveLength(2);
    expect(res.text).not.toMatch(/passwordHash|tokenHash|\$2[aby]\$|theirs/);
  });
});

describe("deleting my account", () => {
  const remove = (s, body) => api().post("/api/v1/users/me/delete").set(auth(s)).send(body);

  it("needs the right password and the word DELETE", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    const wrong = await remove(s, { password: "Wrong#Pass999", confirm: "DELETE" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe("WRONG_PASSWORD");
    expect((await remove(s, { password: PASSWORD, confirm: "delete" })).status).toBe(400);
    expect((await remove(s, { password: PASSWORD })).status).toBe(400);
    expect(await User.findById(u._id)).not.toBeNull();
  });

  it("erases the data, keeps the payment records anonymised, and ends access", async () => {
    const mine = await createUser();
    const theirs = await createUser();
    await populate(mine, "del");
    await populate(theirs, "keep");
    const s = await loginAs(app, mine);
    expect((await api().get("/api/v1/transactions").set(auth(s))).status).toBe(200); // primes the status cache

    expect((await remove(s, { password: PASSWORD, confirm: "DELETE" })).status).toBe(204);

    expect(await User.findById(mine._id)).toBeNull();
    for (const model of [Transaction, Budget, RecurringRule, Notification, Category]) {
      expect(await model.countDocuments({ user: mine._id })).toBe(0);
    }
    const kept = await Payment.findOne({ purchaseOrderId: `AC-done-del-${stamp}` });
    expect(kept).toMatchObject({ user: null, status: "completed" });
    const canceled = await Payment.findOne({ purchaseOrderId: `AC-pend-del-${stamp}` });
    expect(canceled).toMatchObject({ user: null, status: "canceled" });

    expect((await api().get("/api/v1/transactions").set(auth(s))).status).toBe(401);
    expect((await api().post("/api/v1/auth/login").send({ email: mine.email, password: PASSWORD })).status).toBe(401);
    expect(await Transaction.countDocuments({ user: theirs._id })).toBe(2); // other people are untouched
    expect(await Budget.countDocuments({ user: theirs._id })).toBe(1);
  });

  it("lets the same email register again as a fresh account", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await remove(s, { password: PASSWORD, confirm: "DELETE" });
    const res = await api().post("/api/v1/auth/register").send({ name: "Again", email: u.email, password: PASSWORD, confirmPassword: PASSWORD });
    expect(res.status).toBe(202);
    expect((await User.findOne({ email: u.email })).emailVerified).toBe(false);
  });

  it("is not available to admin accounts", async () => {
    const admin = await createUser({ role: "admin" });
    const s = await loginAs(app, admin);
    expect((await remove(s, { password: PASSWORD, confirm: "DELETE" })).status).toBe(403);
    expect(await User.findById(admin._id)).not.toBeNull();
  });
});