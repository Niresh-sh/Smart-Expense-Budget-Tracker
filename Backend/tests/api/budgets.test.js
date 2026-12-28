import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp, waitFor } from "../helpers/app.js";
import { auth, createUser, insertTx, loginAs, seedCategories } from "../helpers/factories.js";
import { Budget } from "../../src/modules/budgets/budget.model.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";

let app, food, transport, salary;
beforeAll(async () => {
  app = await startTestApp();
  await clearDb();
  ({ food, transport, salary } = await seedCategories());
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const NOV = (day, time = "12:00") => new Date(`2026-11-${String(day).padStart(2, "0")}T${time}:00+05:45`);
const status = (s, month) => api().get("/api/v1/budgets/status").set(auth(s)).query({ month });

describe("creating budgets", () => {
  it("allows one budget per expense category", async () => {
    const s = await loginAs(app, await createUser());
    const make = (category, amountPaisa = 1_000_000) => api().post("/api/v1/budgets").set(auth(s)).send({ category: String(category._id), amountPaisa });
    expect((await make(food)).status).toBe(201);
    expect((await make(food)).status).toBe(409);
    const income = await make(salary);
    expect(income.status).toBe(400);
    expect(income.body.message).toMatch(/expense categories/);
    expect((await make(transport, 99.5)).status).toBe(400);
    expect((await make(transport, 0)).status).toBe(400);
  });

  it("caps the Free plan at 5 budgets", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    for (let i = 0; i < 5; i++) {
      const cat = await Category.create({ user: u._id, name: `Custom ${i}`, type: "expense" });
      await Budget.create({ user: u._id, category: cat._id, amountPaisa: 100_000 });
    }
    const res = await api().post("/api/v1/budgets").set(auth(s)).send({ category: String(food._id), amountPaisa: 100_000 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("PLAN_LIMIT");
  });
});

describe("budget status", () => {
  it("moves from ok to warning to exceeded at exactly 80% and 100%", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 1_000_000 });
    const item = async () => (await status(s, "2026-11")).body.data.items[0];

    await insertTx(u, food, { amountPaisa: 790_000, date: NOV(5) });
    expect(await item()).toMatchObject({ percentUsed: 79, level: "ok", remainingPaisa: 210_000 });
    await insertTx(u, food, { amountPaisa: 10_000, date: NOV(6) });
    expect(await item()).toMatchObject({ percentUsed: 80, level: "warning" });
    await insertTx(u, food, { amountPaisa: 200_000, date: NOV(7) });
    expect(await item()).toMatchObject({ percentUsed: 100, level: "exceeded", remainingPaisa: 0 });
    await insertTx(u, food, { amountPaisa: 100_000, date: NOV(8) });
    expect(await item()).toMatchObject({ percentUsed: 110, remainingPaisa: -100_000 });
  });

  it("assigns a transaction to its month in Nepal time", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 1_000_000 });
    await insertTx(u, food, { amountPaisa: 50_000, date: new Date("2026-11-30T18:30:00Z") }); // 00:15 on 1 December in Nepal
    expect((await status(s, "2026-11")).body.data.items[0].spentPaisa).toBe(0);
    expect((await status(s, "2026-12")).body.data.items[0].spentPaisa).toBe(50_000);
  });

  it("ignores other people's spending and income", async () => {
    const u = await createUser();
    const other = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 1_000_000 });
    await insertTx(other, food, { amountPaisa: 900_000, date: NOV(5) });
    await insertTx(u, salary, { type: "income", amountPaisa: 900_000, date: NOV(5) });
    expect((await status(s, "2026-11")).body.data.items[0].spentPaisa).toBe(0);
  });

  it("rejects a malformed month", async () => {
    const s = await loginAs(app, await createUser());
    expect((await status(s, "2026-13")).status).toBe(400);
    expect((await status(s, "nope")).status).toBe(400);
  });
});

describe("dashboard", () => {
  it("adds up the month, the breakdown and the trend", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await insertTx(u, salary, { type: "income", amountPaisa: 5_000_000, date: NOV(1) });
    await insertTx(u, food, { amountPaisa: 1_000_000, date: new Date("2026-10-10T12:00:00+05:45") });
    await insertTx(u, food, { amountPaisa: 1_200_000, date: NOV(10) });
    await insertTx(u, transport, { amountPaisa: 300_000, date: NOV(11) });

    const res = await api().get("/api/v1/dashboard").set(auth(s)).query({ month: "2026-11" });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.summary).toMatchObject({ incomePaisa: 5_000_000, expensePaisa: 1_500_000, balancePaisa: 3_500_000, previousExpensePaisa: 1_000_000, expenseChangePercent: 50 });
    expect(d.categoryBreakdown[0]).toMatchObject({ totalPaisa: 1_200_000, percent: 80 });
    expect(d.categoryBreakdown[0].category.name).toBe("Food & Dining");
    expect(d.monthlyTrend).toHaveLength(6);
    expect(d.monthlyTrend[0].month).toBe("2026-06");
    expect(d.monthlyTrend[0].expensePaisa).toBe(0); // gaps are filled with zeros
    expect(d.monthlyTrend.at(-1)).toMatchObject({ month: "2026-11", incomePaisa: 5_000_000, expensePaisa: 1_500_000 });
  });

  it("is all zeros, not an error, for a new user", async () => {
    const s = await loginAs(app, await createUser());
    const res = await api().get("/api/v1/dashboard").set(auth(s));
    expect(res.status).toBe(200);
    expect(res.body.data.summary).toMatchObject({ incomePaisa: 0, expensePaisa: 0, expenseChangePercent: null });
    expect(res.body.data.categoryBreakdown).toEqual([]);
  });

  it("places 00:45 on 1 January in the new month", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await insertTx(u, food, { amountPaisa: 70_000, date: new Date("2026-12-31T19:00:00Z") });
    const dec = await api().get("/api/v1/dashboard").set(auth(s)).query({ month: "2026-12" });
    const jan = await api().get("/api/v1/dashboard").set(auth(s)).query({ month: "2027-01" });
    expect(dec.body.data.summary.expensePaisa).toBe(0);
    expect(jan.body.data.summary.expensePaisa).toBe(70_000);
  });

  it("validates its parameters", async () => {
    const s = await loginAs(app, await createUser());
    const get = (q) => api().get("/api/v1/dashboard").set(auth(s)).query(q);
    expect((await get({ months: 1 })).status).toBe(400);
    expect((await get({ months: 50 })).status).toBe(400);
    expect((await get({ month: "2026-13" })).status).toBe(400);
  });
});

describe("budget alerts", () => {
  const count = (u, type) => Notification.countDocuments({ user: u._id, type });
  const spend = (s, amountPaisa, extra = {}) =>
    api().post("/api/v1/transactions").set(auth(s)).send({ type: "expense", amountPaisa, category: String(food._id), description: "alert test", ...extra });
  const quiet = () => new Promise((r) => setTimeout(r, 400)); // give a background check time to NOT fire

  it("sends one warning at 80% and one alert at 100%, however many expenses follow", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 100_000 });

    await spend(s, 85_000);
    await waitFor(async () => (await count(u, "budget_warning")) === 1);

    await spend(s, 5_000); // 90%: still the same warning
    await quiet();
    expect(await count(u, "budget_warning")).toBe(1);
    expect(await count(u, "budget_exceeded")).toBe(0);

    await spend(s, 20_000); // 110%
    await waitFor(async () => (await count(u, "budget_exceeded")) === 1);
    expect(await count(u, "budget_warning")).toBe(1);

    await spend(s, 1_000);
    await quiet();
    expect(await count(u, "budget_exceeded")).toBe(1);
  });

  it("stays silent about past months and about income", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 100_000 });
    await spend(s, 500_000, { date: new Date(Date.now() - 40 * 86_400_000).toISOString() });
    await quiet();
    const alerts = await Notification.countDocuments({ user: u._id, type: mongoose.trusted({ $in: ["budget_warning", "budget_exceeded"] }) });
    expect(alerts).toBe(0);
  });
});

