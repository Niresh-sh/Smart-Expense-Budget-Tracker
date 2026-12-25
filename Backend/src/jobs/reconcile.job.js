import mongoose from "mongoose";
import { logger } from "../config/logger.js";
import { Payment } from "../modules/billing/payment.model.js";
import { settlePayment } from "../modules/billing/payment.service.js";
import { paymentProvider } from "../providers/payment/index.js";

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

// The provider and the clock can be injected for testing
export async function reconcilePayments({ provider = paymentProvider, minAgeMs = 2 * MIN, now = new Date() } = {}) {
  const t = now.getTime();

  // 1. Saved, but the server stopped before Khalti was called: nothing to pay, so close it
  const stale = await Payment.updateMany(
    { status: "created", pidx: null, createdAt: mongoose.trusted({ $lt: new Date(t - 60 * MIN) }) },
    { status: "failed" },
  );

  // 2. Pending for over a week: Khalti links last about an hour, so a person must look at it
  const old = await Payment.updateMany(
    { status: "pending", createdAt: mongoose.trusted({ $lt: new Date(t - 7 * DAY) }) },
    { status: "review" },
  );

  // 3. Paid, but the server died before Pro was granted
  const ungranted = await Payment.find({ status: "completed", grantedAt: null }).limit(100);

  // 4. Pending: the user may have paid and never returned. Wait a little so we don't race
  //    a user who is still on the return page.
  const pending = await Payment.find({
    status: "pending",
    pidx: mongoose.trusted({ $type: "string" }),
    createdAt: mongoose.trusted({ $lt: new Date(t - minAgeMs), $gte: new Date(t - 7 * DAY) }),
  })
    .sort({ createdAt: 1 })
    .limit(100);

  const stats = { closedStale: stale.modifiedCount, flaggedOld: old.modifiedCount, checked: 0, errors: 0 };
  for (const payment of [...ungranted, ...pending]) {
    try {
      await settlePayment(payment, provider); // one failure never stops the others
      stats.checked++;
    } catch (err) {
      stats.errors++;
      logger.warn({ code: err.code, paymentId: payment._id }, "Reconcile check failed");
    }
  }

  logger.info(stats, "Payment reconciliation finished");
  return stats;
}