import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { auth, createUser, daysLeft, loginAs, makePro, seedCategories } from "../helpers/factories.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Payment } from "../../src/modules/billing/payment.model.js";
import { RecurringRule } from "../../src/modules/recurring/recurring.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { createCheckout, settlePayment } from "../../src/modules/billing/payment.service.js";
import { consumeUsage, refundUsage } from "../../src/modules/billing/plan.service.js";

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
let n = 0;
const nextPidx = () => `pay${stamp}x${n++}`;

const mkPayment = (user, over = {}) =>
  Payment.create({
    user: user._id, provider: "fake", planId: "monthly", days: 30, amountPaisa: 19_900,
    purchaseOrderId: `T-${stamp}-${n}`, pidx: nextPidx(), status: "pending",
    expiresAt: new Date(Date.now() + 3_600_000), ...over,
  });
const lookup = (res = {}) => ({ name: "fake", lookup: async () => ({ status: "Completed", totalAmountPaisa: 19_900, transactionId: "T1", refunded: false, ...res }) });
const statusOf = async (p) => (await Payment.findById(p._id)).status;

describe("settling a Khalti payment", () => {
  it("grants 30 days once, however often it is checked", async () => {
    const u = await createUser();
    const p = await mkPayment(u);
    await settlePayment(p, lookup());
    expect(await daysLeft(u)).toBe(30);
    await settlePayment(await Payment.findById(p._id), lookup());
    expect(await daysLeft(u)).toBe(30);
    expect((await Payment.findById(p._id)).grantedAt).not.toBeNull();
    expect(await Notification.countDocuments({ user: u._id, type: "subscription" })).toBe(1);
  });

  it("grants once even when six checks run at the same moment", async () => {
    const u = await createUser();
    const p = await mkPayment(u);
    await Promise.all(Array.from({ length: 6 }, async () => settlePayment(await Payment.findById(p._id), lookup())));
    expect(await daysLeft(u)).toBe(30);
  });

  it("adds new time after the current end date", async () => {
    const u = await createUser();
    await settlePayment(await mkPayment(u), lookup());
    await settlePayment(await mkPayment(u, { planId: "yearly", days: 365, amountPaisa: 199_900 }), lookup({ totalAmountPaisa: 199_900 }));
    expect(await daysLeft(u)).toBe(395);
  });

  it("holds a payment for review when the amount is wrong or it is refunded", async () => {
    const u = await createUser();
    const wrong = await mkPayment(u);
    await settlePayment(wrong, lookup({ totalAmountPaisa: 1_000 }));
    expect(await statusOf(wrong)).toBe("review");
    const refunded = await mkPayment(u);
    await settlePayment(refunded, lookup({ refunded: true }));
    expect(await statusOf(refunded)).toBe("review");
    expect(await daysLeft(u)).toBeNull();
  });

  it("keeps pending payments pending and records the other end states", async () => {
    const u = await createUser();
    const cases = [["Pending", "pending"], ["User canceled", "canceled"], ["Expired", "expired"], ["Something new", "review"]];
    for (const [khalti, ours] of cases) {
      const p = await mkPayment(u);
      await settlePayment(p, lookup({ status: khalti }));
      expect(await statusOf(p)).toBe(ours);
    }
    expect(await daysLeft(u)).toBeNull();
  });

  it("finishes a grant that a crash interrupted", async () => {
    const u = await createUser();
    const p = await mkPayment(u);
    await settlePayment(p, lookup());
    await Payment.updateOne({ _id: p._id }, { grantedAt: null }); // pretend the server died before granting
    await User.updateOne({ _id: u._id }, { "plan.tier": "free", "plan.proUntil": null });
    await settlePayment(await Payment.findById(p._id), lookup());
    expect(await daysLeft(u)).toBe(30);
  });

  it("never grants anything for a payment with no owner", async () => {
    const u = await createUser();
    const p = await mkPayment(u, { status: "completed", paidAt: new Date() });
    await Payment.updateOne({ _id: p._id }, { user: null });
    await settlePayment(await Payment.findById(p._id), lookup());
    expect((await Payment.findById(p._id)).grantedAt).toBeNull();
  });
});

describe("starting a checkout", () => {
  const provider = (over = {}) => ({
    name: "fake",
    configured: true,
    initiate: async () => ({ pidx: nextPidx(), paymentUrl: "https://pay.example/checkout", expiresAt: new Date(Date.now() + 3_600_000) }),
    ...over,
  });

  it("takes the price from the server's own plan list", async () => {
    const u = await createUser();
    const { paymentUrl } = await createCheckout(u._id, "monthly", provider());
    expect(paymentUrl).toBe("https://pay.example/checkout");
    expect(await Payment.findOne({ user: u._id })).toMatchObject({ amountPaisa: 19_900, days: 30, status: "pending" });
  });

  it("reuses an open checkout when the button is pressed twice", async () => {
    const u = await createUser();
    const p = provider();
    const first = await createCheckout(u._id, "monthly", p);
    const second = await createCheckout(u._id, "monthly", p);
    expect(second.paymentUrl).toBe(first.paymentUrl);
    expect(await Payment.countDocuments({ user: u._id })).toBe(1);
    await createCheckout(u._id, "yearly", p);
    expect(await Payment.countDocuments({ user: u._id })).toBe(2);
    expect((await Payment.findOne({ user: u._id, planId: "yearly" })).amountPaisa).toBe(199_900);
  });

  it("refuses unknown plans, and records a failed start", async () => {
    const u = await createUser();
    await expect(createCheckout(u._id, "lifetime", provider())).rejects.toMatchObject({ status: 400 });
    await expect(createCheckout(u._id, "monthly", provider({ initiate: async () => { throw new Error("boom"); } }))).rejects.toThrow("boom");
    expect((await Payment.findOne({ user: u._id })).status).toBe("failed");
  });

  it("says payments are unavailable when the provider is not configured", async () => {
    const u = await createUser();
    await expect(createCheckout(u._id, "monthly", provider({ configured: false }))).rejects.toMatchObject({ status: 503 });
  });
});

describe("billing endpoints", () => {
  it("lists the plans publicly, with unlimited as null", async () => {
    const res = await api().get("/api/v1/billing/plans");
    expect(res.status).toBe(200);
    const [free, pro] = res.body.data;
    expect(free.limits.transactionsPerMonth).toBe(100);
    expect(pro.limits.transactionsPerMonth).toBeNull();
    expect(pro.prices.map((p) => p.pricePaisa)).toEqual([19_900, 199_900]);
  });

  it("shows the subscription with usage, and Pro after an upgrade", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    const free = await api().get("/api/v1/billing/subscription").set(auth(s));
    expect(free.body.data).toMatchObject({ tier: "free", usage: { transactionsPerMonth: 0, budgets: 0 } });
    await makePro(u);
    expect((await api().get("/api/v1/billing/subscription").set(auth(s))).body.data.tier).toBe("pro");
  });

  it("answers 503, not 500, when Khalti is not configured", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    expect((await api().post("/api/v1/billing/checkout").set(auth(s)).send({ plan: "monthly" })).status).toBe(503);
    const p = await mkPayment(u);
    expect((await api().post("/api/v1/billing/verify").set(auth(s)).send({ pidx: p.pidx })).status).toBe(503);
    expect(await daysLeft(u)).toBeNull();
  });
});

describe("usage counters and plan limits", () => {
  it("never lets a limit be exceeded, even with parallel requests", async () => {
    const id = new mongoose.Types.ObjectId();
    const seq = [];
    for (let i = 0; i < 3; i++) seq.push(await consumeUsage(id, "ai_parse", "2099-01-01", 2));
    expect(seq).toEqual([true, true, false]);
    await refundUsage(id, "ai_parse", "2099-01-01");
    expect(await consumeUsage(id, "ai_parse", "2099-01-01", 2)).toBe(true);

    const other = new mongoose.Types.ObjectId();
    const results = await Promise.all(Array.from({ length: 6 }, () => consumeUsage(other, "ai_parse", "2099-01-01", 2)));
    expect(results.filter(Boolean)).toHaveLength(2);
  });

  it("caps Free at 3 recurring rules, and Pro at 30", async () => {
    const free = await createUser();
    const s = await loginAs(app, free);
    for (let i = 0; i < 3; i++) {
      await RecurringRule.create({ user: free._id, type: "expense", amountPaisa: 1_000, category: food._id, description: `Rule ${i}`, frequency: "monthly", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date() });
    }
    const body = { type: "expense", amountPaisa: 1_000, category: String(food._id), description: "One more", frequency: "monthly", startDate: "2099-01-15" };
    const blocked = await api().post("/api/v1/recurring").set(auth(s)).send(body);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PLAN_LIMIT");
    await makePro(free);
    expect((await api().post("/api/v1/recurring").set(auth(s)).send(body)).status).toBe(201);
  });

  it("rejects recurring rules that start in the past", async () => {
    const s = await loginAs(app, await createUser());
    const res = await api().post("/api/v1/recurring").set(auth(s)).send({ type: "expense", amountPaisa: 1_000, category: String(food._id), description: "Old", frequency: "monthly", startDate: "2020-01-01" });
    expect(res.status).toBe(400);
  });
});