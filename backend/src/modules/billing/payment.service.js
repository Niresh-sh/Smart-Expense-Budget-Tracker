import crypto from "node:crypto";
import mongoose from "mongoose";
import { PRO_PRICES } from "../../config/plans.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { paymentProvider } from "../../providers/payment/index.js";
import { User } from "../users/user.model.js";
import { notify } from "../notifications/notification.service.js";
import { Payment } from "./payment.model.js";
import { getPlan } from "./plan.service.js";

const prettyDate = (d) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kathmandu" });

export async function createCheckout(userId, planId, provider = paymentProvider) {
  const price = PRO_PRICES.find((p) => p.id === planId);
  if (!price) throw new AppError("Unknown plan", 400);
  if (!provider.configured) throw new AppError("Payments are not available right now", 503, "PAYMENTS_NOT_CONFIGURED");

  // A double-click reuses the open checkout instead of creating a second one
  const open = await Payment.findOne({
    user: userId,
    planId,
    status: "pending",
    expiresAt: mongoose.trusted({ $gt: new Date(Date.now() + 2 * 60 * 1000) }),
  }).sort({ createdAt: -1 });
  if (open) return { paymentUrl: open.paymentUrl };

  const payment = await Payment.create({
    user: userId,
    provider: provider.name,
    planId,
    days: price.days,
    amountPaisa: price.pricePaisa, // always from our config, never from the request
    purchaseOrderId: `PRO-${crypto.randomUUID()}`,
  });

  try {
    const init = await provider.initiate({
      purchaseOrderId: payment.purchaseOrderId,
      orderName: `Smart Tracker Pro (${price.months === 12 ? "1 year" : "1 month"})`,
      amountPaisa: payment.amountPaisa,
      returnUrl: `${env.APP_URL}/billing/return`,
      websiteUrl: env.APP_URL,
    });
    payment.set({ pidx: init.pidx, paymentUrl: init.paymentUrl, expiresAt: init.expiresAt, status: "pending" });
    await payment.save();
    return { paymentUrl: payment.paymentUrl };
  } catch (err) {
    payment.status = "failed";
    await payment.save();
    throw err;
  }
}

// Adds days to Pro in ONE atomic database step: from now, or from the current end date if still Pro
export async function extendPro(userId, days) {
  await User.collection.updateOne({ _id: userId }, [
    {
      $set: {
        "plan.tier": "pro",
        "plan.proUntil": {
          $dateAdd: {
            startDate: { $max: ["$$NOW", { $ifNull: ["$plan.proUntil", "$$NOW"] }] },
            unit: "day",
            amount: days,
          },
        },
      },
    },
  ]);
  const user = await User.findById(userId).select("plan");
  return user.plan.proUntil;
}

// Grants Pro at most once per payment: only the request that flips grantedAt does the work
async function ensureGranted(paymentId) {
   const claimed = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "completed", grantedAt: null, user: mongoose.trusted({ $ne: null }) },
    { grantedAt: new Date() },
    { returnDocument: "after" },
  );
  if (!claimed) return;

  let proUntil;
  try {
    proUntil = await extendPro(claimed.user, claimed.days);
  } catch (err) {
    await Payment.updateOne({ _id: paymentId }, { grantedAt: null }); // release the claim so a retry can finish
    throw err;
  }
  await Payment.updateOne({ _id: paymentId }, { proUntilAfter: proUntil });

  try {
    await notify(claimed.user, {
      type: "subscription",
      title: "Pro plan activated",
      message: `Thank you! Your Pro plan is active until ${prettyDate(proUntil)}.`,
      data: { paymentId: paymentId.toString() },
      dedupeKey: `payment:${paymentId}`,
      email: true,
    });
  } catch (err) {
    logger.error({ err }, "Failed to create the payment notification"); // never undo a granted plan for this
  }
}

// The provider is injectable, so the logic can be tested without Khalti
export async function settlePayment(payment, provider = paymentProvider) {
  if (payment.status === "completed") {
    await ensureGranted(payment._id); // finishes a grant that a crash interrupted
    return Payment.findById(payment._id);
  }
  if (!payment.pidx) return payment;

  const r = await provider.lookup(payment.pidx);
  const lookup = {
    status: r.status,
    totalAmountPaisa: r.totalAmountPaisa,
    transactionId: r.transactionId,
    refunded: r.refunded,
    checkedAt: new Date(),
  };
  const notDone = { _id: payment._id, status: mongoose.trusted({ $ne: "completed" }) };
  const stillOpen = { _id: payment._id, status: mongoose.trusted({ $in: ["created", "pending"] }) };

  switch (r.status) {
    case "Completed": {
      if (r.totalAmountPaisa !== payment.amountPaisa || r.refunded) {
        logger.error({ paymentId: payment._id, expected: payment.amountPaisa, got: r.totalAmountPaisa }, "Payment amount mismatch");
        await Payment.updateOne(notDone, { status: "review", lastLookup: lookup });
        break;
      }
      await Payment.updateOne(notDone, {
        status: "completed",
        providerTransactionId: r.transactionId,
        paidAt: new Date(),
        lastLookup: lookup,
      });
      await ensureGranted(payment._id);
      break;
    }
    case "User canceled":
      await Payment.updateOne(stillOpen, { status: "canceled", lastLookup: lookup });
      break;
    case "Expired":
      await Payment.updateOne(stillOpen, { status: "expired", lastLookup: lookup });
      break;
    case "Pending":
    case "Initiated":
      await Payment.updateOne(notDone, { lastLookup: lookup }); // still waiting: do not grant, do not fail
      break;
    case "Refunded":
    case "Partially refunded":
      // A refund after the grant needs a person to decide about the plan (admin panel, step 7d)
      logger.error({ paymentId: payment._id, status: r.status }, "Payment refunded: review the user's plan");
      await Payment.updateOne({ _id: payment._id }, { status: "refunded", lastLookup: lookup });
      break;
    default:
      logger.error({ paymentId: payment._id, status: r.status }, "Unknown payment status: holding");
      await Payment.updateOne(stillOpen, { status: "review", lastLookup: lookup });
  }
  return Payment.findById(payment._id);
}

// pidx must belong to THIS user. Another account's pidx is simply "not found".
export async function verifyPayment(userId, pidx) {
  const payment = await Payment.findOne({ user: userId, pidx });
  if (!payment) throw new AppError("Payment not found", 404);
  const settled = await settlePayment(payment);
  const plan = await getPlan(userId);
  return { status: settled.status, paidAt: settled.paidAt, tier: plan.tier, proUntil: plan.proUntil };
}

export async function listPayments(userId) {
  const items = await Payment.find({ user: userId }).sort({ createdAt: -1 }).limit(10).lean();
  return items.map((p) => ({
    id: p._id.toString(),
    planId: p.planId,
    amountPaisa: p.amountPaisa,
    status: p.status,
    createdAt: p.createdAt,
    paidAt: p.paidAt ?? null,
    pidx: p.status === "pending" ? p.pidx : null, // only needed for the "Check status" button
  }));
}