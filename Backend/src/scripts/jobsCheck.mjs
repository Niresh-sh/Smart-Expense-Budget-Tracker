import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { reconcilePayments } from "../jobs/reconcile.job.js";
import { runPlanJob } from "../jobs/plans.job.js";

await connectDB();
const stamp = Date.now();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const report = (name, ok, detail = "") => console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);

const mkUser = (tag, plan = {}) =>
  User.create({
    name: `Jobs ${tag}`,
    email: `jobs-${tag}-${stamp}@example.com`,
    passwordHash: "x",
    emailVerified: true,
    preferences: { emailNotifications: false }, // no email during the test
    plan,
  });
const daysLeft = async (u) => {
  const x = await User.findById(u._id);
  return x.plan.proUntil ? Math.round((x.plan.proUntil - Date.now()) / DAY) : null;
};

// ---------- reconcile ----------
const payer = await mkUser("payer", { tier: "free" });
let n = 0;
const mkPay = (over = {}) =>
  Payment.create({
    user: payer._id, provider: "fake", planId: "monthly", days: 30, amountPaisa: 19_900,
    purchaseOrderId: `JOB-${stamp}-${n}`, pidx: `job${stamp}x${n++}`, status: "pending",
    expiresAt: new Date(Date.now() + 3_600_000), ...over,
  });
const backdate = (p, ms) => Payment.collection.updateOne({ _id: p._id }, { $set: { createdAt: new Date(Date.now() - ms) } });

const outcomes = new Map();
const checked = [];
const completed = { status: "Completed", totalAmountPaisa: 19_900, transactionId: "T", refunded: false };
const provider = {
  name: "fake",
  lookup: async (pidx) => {
    const f = outcomes.get(pidx);
    if (!f) throw new Error("not a test payment"); // real payments in this database are never answered
    checked.push(pidx);
    return f();
  },
};

const A = await mkPay(); await backdate(A, 10 * MIN);          // old pending, will be paid
const B = await mkPay();                                        // young pending
const C = await mkPay({ status: "completed", paidAt: new Date() }); // paid, grant interrupted
const D = await mkPay({ status: "created", pidx: undefined });  // never reached the provider
await backdate(D, 2 * 60 * MIN);
const E = await mkPay(); await backdate(E, 10 * MIN);           // lookup fails
const F = await mkPay(); await backdate(F, 10 * MIN);           // pays fine
const G = await mkPay(); await backdate(G, 8 * DAY);            // a week old

outcomes.set(A.pidx, () => completed);
outcomes.set(B.pidx, () => completed);
outcomes.set(E.pidx, () => { throw new Error("provider down"); });
outcomes.set(F.pidx, () => completed);

await reconcilePayments({ provider });

const st = async (p) => (await Payment.findById(p._id)).status;
report("old pending payment is settled", (await st(A)) === "completed");
report("young pending payment is not checked", (await st(B)) === "pending" && !checked.includes(B.pidx));
report("interrupted grant is finished", (await Payment.findById(C._id)).grantedAt != null);
report("payment that never reached the provider is failed", (await st(D)) === "failed");
report("a failing lookup does not stop the others", (await st(E)) === "pending" && (await st(F)) === "completed");
report("week-old pending payment is flagged for review", (await st(G)) === "review" && !checked.includes(G.pidx));
const total = await daysLeft(payer);
report("Pro granted once per paid payment (A, C, F = 3 x 30 days)", total === 90, `(${total} days)`);

// ---------- plan job ----------
const soon = await mkUser("soon", { tier: "pro", proUntil: new Date(Date.now() + 2 * DAY) });
const far = await mkUser("far", { tier: "pro", proUntil: new Date(Date.now() + 20 * DAY) });
const ended = await mkUser("ended", { tier: "pro", proUntil: new Date(Date.now() - 60 * MIN) });
const free = await mkUser("free", { tier: "free" });
const count = (u, title) => Notification.countDocuments({ user: u._id, title });

await runPlanJob();
report("reminder sent 3 days before the end", (await count(soon, "Your Pro plan ends soon")) === 1);
report("no reminder when the end is far away", (await count(far, "Your Pro plan ends soon")) === 0);
const endedUser = await User.findById(ended._id);
report("ended plan moves to free with one notice", endedUser.plan.tier === "free" && (await count(ended, "Your Pro plan has ended")) === 1);
report("free user gets nothing", (await Notification.countDocuments({ user: free._id })) === 0);

await runPlanJob();
report("running again sends nothing twice", (await count(soon, "Your Pro plan ends soon")) === 1 && (await count(ended, "Your Pro plan has ended")) === 1);

await User.updateOne({ _id: soon._id }, { "plan.proUntil": new Date(Date.now() + 2.5 * DAY) }); // a different end date
await runPlanJob();
report("a new end date allows a new reminder", (await count(soon, "Your Pro plan ends soon")) === 2);

// ---------- cleanup ----------
await new Promise((r) => setTimeout(r, 500));
const ids = [payer, soon, far, ended, free].map((u) => u._id);
const inIds = () => mongoose.trusted({ $in: ids });
await Payment.deleteMany({ user: inIds() });
await Notification.deleteMany({ user: inIds() });
await User.deleteMany({ _id: inIds() });
await disconnectDB();