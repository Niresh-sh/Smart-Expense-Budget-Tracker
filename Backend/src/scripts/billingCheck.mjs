import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { settlePayment } from "../modules/billing/payment.service.js";

await connectDB();
const stamp = Date.now();
const user = await User.create({
  name: "Billing Check",
  email: `billing-check-${stamp}@example.com`,
  passwordHash: "x",
  emailVerified: true,
  preferences: { emailNotifications: false }, // no email during the test
});

let n = 0;
const make = (over = {}) =>
  Payment.create({
    user: user._id, provider: "fake", planId: "monthly", days: 30, amountPaisa: 19_900,
    purchaseOrderId: `CHK-${stamp}-${n}`, pidx: `chk${stamp}x${n++}`, status: "pending",
    expiresAt: new Date(Date.now() + 3_600_000), ...over,
  });
const fake = (res) => ({ name: "fake", lookup: async () => ({ transactionId: "T1", refunded: false, totalAmountPaisa: 19_900, ...res }) });
const daysLeft = async () => {
  const u = await User.findById(user._id);
  return u.plan.proUntil ? Math.round((u.plan.proUntil - Date.now()) / 86_400_000) : null;
};
const report = (name, ok, detail) => console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);

const p1 = await make();
await settlePayment(p1, fake({ status: "Completed" }));
let d = await daysLeft();
report("completed grants 30 days", d === 30, `(${d} days)`);

await settlePayment(await Payment.findById(p1._id), fake({ status: "Completed" }));
d = await daysLeft();
report("settling again does not grant twice", d === 30, `(${d} days)`);

const p2 = await make();
await Promise.all(Array.from({ length: 6 }, async () => settlePayment(await Payment.findById(p2._id), fake({ status: "Completed" }))));
d = await daysLeft();
report("6 parallel settles grant once and stack on the first", d === 60, `(${d} days)`);

const p3 = await make();
await settlePayment(p3, fake({ status: "Completed", totalAmountPaisa: 1_000 }));
report("wrong amount goes to review and grants nothing", (await Payment.findById(p3._id)).status === "review" && (await daysLeft()) === 60, "");

const p4 = await make();
await settlePayment(p4, fake({ status: "Completed", refunded: true }));
report("refunded flag blocks the grant", (await Payment.findById(p4._id)).status === "review" && (await daysLeft()) === 60, "");

const p5 = await make();
await settlePayment(p5, fake({ status: "Pending" }));
report("pending stays pending, no grant", (await Payment.findById(p5._id)).status === "pending" && (await daysLeft()) === 60, "");

const p6 = await make();
await settlePayment(p6, fake({ status: "User canceled" }));
report("canceled", (await Payment.findById(p6._id)).status === "canceled", "");

const p7 = await make();
await settlePayment(p7, fake({ status: "Expired" }));
report("expired", (await Payment.findById(p7._id)).status === "expired", "");

const p8 = await make();
await settlePayment(p8, fake({ status: "Something new" }));
report("unknown status is held for review", (await Payment.findById(p8._id)).status === "review", "");

const p9 = await make({ planId: "yearly", days: 365, amountPaisa: 199_900 });
await settlePayment(p9, fake({ status: "Completed", totalAmountPaisa: 199_900 }));
d = await daysLeft();
report("yearly extends from the current end date", d === 425, `(${d} days)`);

const p10 = await make();
await settlePayment(p10, fake({ status: "Completed" }));
await Payment.updateOne({ _id: p10._id }, { grantedAt: null }); // simulate a crash between "paid" and "granted"
const before = await daysLeft();
await settlePayment(await Payment.findById(p10._id), fake({ status: "Completed" }));
report("an interrupted grant is finished on the next check", (await daysLeft()) === before + 30, `(${before} -> ${await daysLeft()} days)`);

await new Promise((r) => setTimeout(r, 500));
await Payment.deleteMany({ user: user._id });
await Notification.deleteMany({ user: user._id });
await User.deleteOne({ _id: user._id });
await disconnectDB();