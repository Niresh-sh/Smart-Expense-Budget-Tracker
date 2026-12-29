import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { createUser, insertTx, makePro, seedCategories } from "../helpers/factories.js";
import { Insight } from "../../src/modules/ai/insight.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Payment } from "../../src/modules/billing/payment.model.js";
import { RecurringRule } from "../../src/modules/recurring/recurring.model.js";
import { Transaction } from "../../src/modules/transactions/transaction.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { runRecurring } from "../../src/jobs/recurring.job.js";
import { reconcilePayments } from "../../src/jobs/reconcile.job.js";
import { runPlanJob } from "../../src/jobs/plans.job.js";
import { runInsightsJob } from "../../src/jobs/insights.job.js";
import { dateOnlyToNpt } from "../../src/utils/month.js";

let food;
beforeAll(async () => {
  await startTestApp();
  await clearDb();
  ({ food } = await seedCategories());
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const stamp = Date.now();
let n = 0;

describe("recurring transactions", () => {
  const rule = (u, over = {}) =>
    RecurringRule.create({
      user: u._id, type: "expense", amountPaisa: 15_000, category: food._id, description: "Rent",
      frequency: "weekly", startDate: dateOnlyToNpt("2026-12-01"), nextRunAt: dateOnlyToNpt("2026-12-01"), ...over,
    });
  const created = (r) => Transaction.find({ recurringRule: r._id }).sort({ date: 1 });
  const NOW = new Date("2026-12-09T00:00:00Z");

  it("creates every occurrence that is due, and schedules the next one", async () => {
    const u = await createUser();
    const r = await rule(u);
    await runRecurring(NOW);
    const txs = await created(r);
    expect(txs.map((t) => t.date.toISOString())).toEqual(["2026-11-30T18:15:00.000Z", "2026-12-07T18:15:00.000Z"]);
    expect(txs.every((t) => t.source === "recurring")).toBe(true);
    expect((await RecurringRule.findById(r._id)).nextRunAt.toISOString()).toBe("2026-12-14T18:15:00.000Z");
    expect(await Notification.countDocuments({ user: u._id, type: "recurring_created" })).toBe(2);
  });

  it("never duplicates a transaction, even if the schedule is rewound", async () => {
    const u = await createUser();
    const r = await rule(u);
    await runRecurring(NOW);
    await runRecurring(NOW);
    expect(await created(r)).toHaveLength(2);
    await RecurringRule.updateOne({ _id: r._id }, { nextRunAt: dateOnlyToNpt("2026-12-01") }); // as if a crash lost the update
    await runRecurring(NOW);
    expect(await created(r)).toHaveLength(2);
    expect(await Notification.countDocuments({ user: u._id, type: "recurring_created" })).toBe(2);
  });

  it("skips paused rules, disabled users, and rules that are not due yet", async () => {
    const u = await createUser();
    const paused = await rule(u, { active: false });
    const notDue = await rule(u, { nextRunAt: dateOnlyToNpt("2027-01-01"), startDate: dateOnlyToNpt("2027-01-01") });
    const gone = await createUser({ status: "disabled" });
    const disabled = await rule(gone);
    await runRecurring(NOW);
    for (const r of [paused, notDue, disabled]) expect(await created(r)).toHaveLength(0);
  });

  it("switches a rule off after its end date", async () => {
    const u = await createUser();
    const r = await rule(u, { frequency: "monthly", dayOfMonth: 1, endDate: dateOnlyToNpt("2026-12-20") });
    await runRecurring(NOW);
    expect(await created(r)).toHaveLength(1);
    expect((await RecurringRule.findById(r._id)).active).toBe(false);
  });
});

describe("payment reconciliation", () => {
  const pay = async (u, over = {}) => {
    n++;
    return Payment.create({
      user: u._id, provider: "fake", planId: "monthly", days: 30, amountPaisa: 19_900,
      purchaseOrderId: `J-${stamp}-${n}`, pidx: `job${stamp}x${n}`, status: "pending", ...over,
    });
  };
  const backdate = (p, ms) => Payment.collection.updateOne({ _id: p._id }, { $set: { createdAt: new Date(Date.now() - ms) } });

  it("settles old pending payments, leaves young ones, and survives a failing lookup", async () => {
    const u = await createUser();
    const outcomes = new Map();
    const provider = {
      name: "fake",
      lookup: async (pidx) => {
        const f = outcomes.get(pidx);
        if (!f) throw new Error("not a test payment");
        return f();
      },
    };
    const paid = () => ({ status: "Completed", totalAmountPaisa: 19_900, transactionId: "T", refunded: false });

    const old = await pay(u); await backdate(old, 10 * MIN);
    const young = await pay(u);
    const broken = await pay(u); await backdate(broken, 10 * MIN);
    const interrupted = await pay(u, { status: "completed", paidAt: new Date() });
    const unsent = await pay(u, { status: "created", pidx: undefined }); await backdate(unsent, 2 * 60 * MIN);
    const ancient = await pay(u); await backdate(ancient, 8 * DAY);
    outcomes.set(old.pidx, paid);
    outcomes.set(young.pidx, paid);
    outcomes.set(broken.pidx, () => { throw new Error("provider down"); });

    await reconcilePayments({ provider });

    const status = async (p) => (await Payment.findById(p._id)).status;
    expect(await status(old)).toBe("completed");
    expect(await status(young)).toBe("pending");
    expect(await status(broken)).toBe("pending");
    expect((await Payment.findById(interrupted._id)).grantedAt).not.toBeNull();
    expect(await status(unsent)).toBe("failed");
    expect(await status(ancient)).toBe("review");
  });
});

describe("plan reminders and expiry", () => {
  const titled = (u, title) => Notification.countDocuments({ user: u._id, title });

  it("reminds once per end date, ends expired plans, and leaves others alone", async () => {
    const soon = await createUser({ plan: { tier: "pro", proUntil: new Date(Date.now() + 2 * DAY) } });
    const far = await createUser({ plan: { tier: "pro", proUntil: new Date(Date.now() + 20 * DAY) } });
    const ended = await createUser({ plan: { tier: "pro", proUntil: new Date(Date.now() - 60 * MIN) } });
    const free = await createUser();

    await runPlanJob();
    expect(await titled(soon, "Your Pro plan ends soon")).toBe(1);
    expect(await titled(far, "Your Pro plan ends soon")).toBe(0);
    expect((await User.findById(ended._id)).plan.tier).toBe("free");
    expect(await titled(ended, "Your Pro plan has ended")).toBe(1);
    expect(await Notification.countDocuments({ user: free._id })).toBe(0);

    await runPlanJob();
    expect(await titled(soon, "Your Pro plan ends soon")).toBe(1);
    expect(await titled(ended, "Your Pro plan has ended")).toBe(1);

    await User.updateOne({ _id: soon._id }, { "plan.proUntil": new Date(Date.now() + 2.5 * DAY) }); // renewed, then ending again
    await runPlanJob();
    expect(await titled(soon, "Your Pro plan ends soon")).toBe(2);
  });

  it("does not downgrade a user whose end date moved after the job read it", async () => {
    const u = await createUser({ plan: { tier: "pro", proUntil: new Date(Date.now() + 5 * DAY) } });
    await runPlanJob();
    expect((await User.findById(u._id)).plan.tier).toBe("pro");
  });
});

describe("scheduled monthly insight", () => {
  it("writes last month's insight for active Pro users only, once", async () => {
    const pro = await createUser();
    await makePro(pro, 800);
    const free = await createUser();
    for (const u of [pro, free]) await insertTx(u, food, { amountPaisa: 120_000, date: new Date("2025-12-10T12:00:00+05:45") });

    const now = new Date("2026-01-03T06:00:00Z");
    await runInsightsJob({ now });
    expect(await Insight.countDocuments({ user: pro._id, period: "2025-12" })).toBe(1);
    expect(await Insight.countDocuments({ user: free._id })).toBe(0);
    expect(await Notification.countDocuments({ user: pro._id, title: "Your monthly insight is ready" })).toBe(1);

    const again = await runInsightsJob({ now });
    expect(again.created).toBe(0);
    expect(await Notification.countDocuments({ user: pro._id, title: "Your monthly insight is ready" })).toBe(1);
  });

  it("only acts in the first week of a month", async () => {
    const res = await runInsightsJob({ now: new Date("2026-01-20T06:00:00Z") });
    expect(res.skipped).toMatch(/first week/);
  });
});