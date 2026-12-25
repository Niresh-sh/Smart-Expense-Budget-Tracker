import mongoose from "mongoose";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex } from "../../utils/escapeRegex.js";
import { User } from "../users/user.model.js";
import { RefreshToken } from "../auth/refreshToken.model.js";
import { Payment } from "../billing/payment.model.js";
import { effectiveTier } from "../billing/tier.js";
import { getSubscription } from "../billing/billing.service.js";
import { extendPro, listPayments, settlePayment } from "../billing/payment.service.js";
import { notify } from "../notifications/notification.service.js";
import { AuditLog } from "./audit.model.js";
import { forgetUser } from "../../middleware/auth.js";

const DAY = 24 * 60 * 60 * 1000;
const meta = (page, limit, total) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });
const prettyDate = (d) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kathmandu" });

const audit = (adminId, action, fields) => AuditLog.create({ admin: adminId, action, ...fields });

function userDto(u) {
  const tier = effectiveTier(u.plan);
  return {
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    emailVerified: u.emailVerified,
    tier,
    proUntil: tier === "pro" ? u.plan.proUntil : null,
    createdAt: u.createdAt,
  };
}

async function safeNotify(userId, payload) {
  try {
    await notify(userId, payload);
  } catch (err) {
    logger.error({ err }, "Admin action notification failed"); // never undo the action for this
  }
}

// ---------- stats ----------
export async function getStats() {
  const now = new Date();
  const since = new Date(now.getTime() - 30 * DAY);
  const sum = (match) => [{ $match: match }, { $group: { _id: null, total: { $sum: "$amountPaisa" }, count: { $sum: 1 } } }];

  const [total, active, pro, joined, recent, allTime, attention, pending] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ status: "active" }),
    User.countDocuments({ "plan.tier": "pro", "plan.proUntil": mongoose.trusted({ $gt: now }) }),
    User.countDocuments({ createdAt: mongoose.trusted({ $gte: since }) }),
    Payment.aggregate(sum({ status: "completed", paidAt: { $gte: since } })),
    Payment.aggregate(sum({ status: "completed" })),
    Payment.countDocuments({ status: mongoose.trusted({ $in: ["review", "refunded"] }), resolvedAt: null }),
    Payment.countDocuments({ status: "pending" }),
  ]);

  return {
    users: { total, active, pro, newLast30Days: joined },
    revenue: {
      last30DaysPaisa: recent[0]?.total ?? 0,
      paymentsLast30Days: recent[0]?.count ?? 0,
      allTimePaisa: allTime[0]?.total ?? 0,
    },
    payments: { needAttention: attention, pending },
  };
}

// ---------- users ----------
export async function listUsers({ search, plan, status, page, limit }) {
  const now = new Date();
  const conds = [];
  if (status) conds.push({ status });
  if (search) {
    const rx = mongoose.trusted({ $regex: escapeRegex(search), $options: "i" });
    conds.push({ $or: [{ email: rx }, { name: rx }] });
  }
  if (plan === "pro") conds.push({ "plan.tier": "pro", "plan.proUntil": mongoose.trusted({ $gt: now }) });
  if (plan === "free") {
    conds.push({ $or: [{ "plan.tier": "free" }, { "plan.proUntil": null }, { "plan.proUntil": mongoose.trusted({ $lte: now }) }] });
  }
  const filter = conds.length ? { $and: conds } : {};

  const [items, count] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return { items: items.map(userDto), ...meta(page, limit, count) };
}

export async function getUserDetail(id) {
  const user = await User.findById(id).lean();
  if (!user) throw new AppError("User not found", 404);

  const [subscription, payments, history] = await Promise.all([
    getSubscription(id),
    listPayments(id),
    AuditLog.find({ targetUser: id }).sort({ createdAt: -1 }).limit(10).populate("admin", "email").lean(),
  ]);

  return {
    user: userDto(user),
    subscription,
    payments,
    history: history.map((h) => ({
      id: h._id.toString(),
      action: h.action,
      reason: h.reason,
      admin: h.admin?.email,
      createdAt: h.createdAt,
    })),
  };
}

export async function setUserStatus(adminId, targetId, status, reason, ip) {
  if (String(adminId) === String(targetId)) throw new AppError("You can't change your own account status", 400);
  const target = await User.findById(targetId);
  if (!target) throw new AppError("User not found", 404);
  if (target.role === "admin") throw new AppError("Admin accounts can't be disabled here", 403);
  if (target.status === status) return userDto(target.toObject());

  target.status = status;
  await target.save();
   forgetUser(target._id); // takes effect immediately in this process
  if (status === "disabled") {
    await RefreshToken.updateMany({ user: target._id, revokedAt: null }, { revokedAt: new Date() }); // ends their sessions
  }
  await audit(adminId, status === "disabled" ? "user.disable" : "user.enable", { targetUser: target._id, reason, ip });
  return userDto(target.toObject());
}

export async function grantPro(adminId, targetId, { days, reason }, ip) {
  const target = await User.findById(targetId).select("_id");
  if (!target) throw new AppError("User not found", 404);

  const proUntil = await extendPro(target._id, days);
  const entry = await audit(adminId, "plan.grant", { targetUser: target._id, reason, details: { days, proUntil }, ip });
  await safeNotify(target._id, {
    type: "subscription",
    title: "Pro plan updated",
    message: `Support added ${days} days of Pro to your account. It is active until ${prettyDate(proUntil)}.`,
    dedupeKey: `admin-plan:${entry._id}`,
    email: true,
  });
  return getUserDetail(targetId);
}

export async function revokePro(adminId, targetId, { reason }, ip) {
  const target = await User.findById(targetId).select("_id");
  if (!target) throw new AppError("User not found", 404);

  await User.updateOne({ _id: target._id }, { "plan.tier": "free", "plan.proUntil": null });
  const entry = await audit(adminId, "plan.revoke", { targetUser: target._id, reason, ip });
  await safeNotify(target._id, {
    type: "subscription",
    title: "Your Pro plan was ended",
    message: "Support ended your Pro plan. You are on the Free plan now. Please contact support if this is unexpected.",
    dedupeKey: `admin-plan:${entry._id}`,
    email: true,
  });
  return getUserDetail(targetId);
}

// ---------- payments ----------
const paymentDto = (p) => ({
  id: p._id.toString(),
  user: p.user && { id: p.user._id.toString(), email: p.user.email, name: p.user.name },
  planId: p.planId,
  amountPaisa: p.amountPaisa,
  status: p.status,
  createdAt: p.createdAt,
  paidAt: p.paidAt ?? null,
  granted: Boolean(p.grantedAt),
  pidx: p.pidx,
  providerTransactionId: p.providerTransactionId,
  lookup: p.lastLookup && { status: p.lastLookup.status, totalAmountPaisa: p.lastLookup.totalAmountPaisa, refunded: p.lastLookup.refunded },
  resolvedAt: p.resolvedAt,
  resolution: p.resolution,
});

export async function listAllPayments({ status, page, limit }) {
  const filter = {};
  if (status === "attention") {
    filter.status = mongoose.trusted({ $in: ["review", "refunded"] });
    filter.resolvedAt = null;
  } else if (status) {
    filter.status = status;
  }
  const [items, count] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("user", "email name").lean(),
    Payment.countDocuments(filter),
  ]);
  return { items: items.map(paymentDto), ...meta(page, limit, count) };
}

export async function resolvePayment(adminId, paymentId, note, ip) {
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: mongoose.trusted({ $in: ["review", "refunded"] }), resolvedAt: null },
    { resolvedAt: new Date(), resolvedBy: adminId, resolution: note },
    { returnDocument: "after" },
  );
  if (!payment) throw new AppError("This payment isn't waiting for attention", 400);
  await audit(adminId, "payment.resolve", { targetPayment: payment._id, targetUser: payment.user, reason: note, ip });
  return { id: payment._id.toString(), resolvedAt: payment.resolvedAt };
}

export async function recheckPayment(adminId, paymentId, ip) {
  const payment = await Payment.findOne({ _id: paymentId, status: mongoose.trusted({ $in: ["review", "pending"] }) });
  if (!payment) throw new AppError("Only payments in review or pending can be rechecked", 400);

  const settled = await settlePayment(payment); // asks Khalti again. Grants only if it is truly Completed.
  await audit(adminId, "payment.recheck", { targetPayment: payment._id, targetUser: payment.user, details: { resultStatus: settled.status }, ip });
  return { id: payment._id.toString(), status: settled.status };
}

// ---------- audit ----------
export async function listAudit({ page, limit }) {
  const [items, count] = await Promise.all([
    AuditLog.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate("admin", "email").populate("targetUser", "email").lean(),
    AuditLog.countDocuments({}),
  ]);
  return {
    items: items.map((a) => ({
      id: a._id.toString(),
      action: a.action,
      reason: a.reason,
      details: a.details,
      admin: a.admin?.email,
      target: a.targetUser?.email,
      createdAt: a.createdAt,
    })),
    ...meta(page, limit, count),
  };
}