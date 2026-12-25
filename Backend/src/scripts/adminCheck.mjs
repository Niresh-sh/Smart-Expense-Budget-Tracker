import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { RefreshToken } from "../modules/auth/refreshToken.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { AuditLog } from "../modules/admin/audit.model.js";
import { requireAdmin } from "../middleware/admin.js";
import * as admin from "../modules/admin/admin.service.js";

await connectDB();
const stamp = Date.now();
const report = (name, ok, detail = "") => console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
const mk = (tag, extra = {}) =>
  User.create({
    name: `Admincheck ${stamp} ${tag}`,
    email: `admincheck-${tag}-${stamp}@example.com`,
    passwordHash: "x",
    emailVerified: true,
    preferences: { emailNotifications: false },
    ...extra,
  });
const failure = async (p) => {
  try { await p; return null; } catch (e) { return e.status ?? "error"; }
};
const guard = (id) => new Promise((resolve) => requireAdmin({ user: { id: id.toString() } }, {}, resolve));
const daysLeft = async (u) => {
  const x = await User.findById(u._id);
  return x.plan.proUntil ? Math.round((x.plan.proUntil - Date.now()) / 86_400_000) : null;
};

const boss = await mk("boss", { role: "admin" });
const other = await mk("other", { role: "admin" });
const user = await mk("user");
const ids = [boss, other, user].map((u) => u._id);
const ip = "127.0.0.1";

// guard
report("guard lets an admin through", (await guard(boss._id)) === undefined);
report("guard blocks a normal user", (await guard(user._id))?.status === 403);
await User.updateOne({ _id: other._id }, { role: "user" }); // demoted while their token still says admin
report("guard blocks a demoted admin at once", (await guard(other._id))?.status === 403);
await User.updateOne({ _id: other._id }, { role: "admin" });

// plan actions
await admin.grantPro(boss._id.toString(), user._id.toString(), { days: 30, reason: "testing a grant" }, ip);
report("grant adds 30 days", (await daysLeft(user)) === 30);
await admin.grantPro(boss._id.toString(), user._id.toString(), { days: 30, reason: "testing a second grant" }, ip);
report("a second grant stacks (60 days)", (await daysLeft(user)) === 60);
await admin.revokePro(boss._id.toString(), user._id.toString(), { reason: "testing a revoke" }, ip);
const afterRevoke = await User.findById(user._id);
report("revoke returns the user to free", afterRevoke.plan.tier === "free" && afterRevoke.plan.proUntil === null);
report("the user was notified of each plan change", (await Notification.countDocuments({ user: user._id })) === 3);

// disable and enable
await RefreshToken.create({ user: user._id, tokenHash: `t-${stamp}`, family: "f", expiresAt: new Date(Date.now() + 86_400_000) });
await admin.setUserStatus(boss._id.toString(), user._id.toString(), "disabled", "testing a disable", ip);
const tok = await RefreshToken.findOne({ tokenHash: `t-${stamp}` });
report("disable sets the status and revokes sessions", (await User.findById(user._id)).status === "disabled" && tok.revokedAt != null);
await admin.setUserStatus(boss._id.toString(), user._id.toString(), "active", "testing an enable", ip);
report("enable works", (await User.findById(user._id)).status === "active");
report("an admin can't disable themselves", (await failure(admin.setUserStatus(boss._id.toString(), boss._id.toString(), "disabled", "testing self", ip))) === 400);
report("an admin can't disable another admin", (await failure(admin.setUserStatus(boss._id.toString(), other._id.toString(), "disabled", "testing admin", ip))) === 403);

// search and filters
const byName = await admin.listUsers({ search: `Admincheck ${stamp}`, page: 1, limit: 10 });
report("search by name finds all three", byName.total === 3, `(${byName.total})`);
const byMail = await admin.listUsers({ search: `admincheck-user-${stamp}`, page: 1, limit: 10 });
report("search by email finds exactly one", byMail.total === 1);
const odd = await admin.listUsers({ search: "(a+)+$", page: 1, limit: 10 });
report("a regex-style search is treated as plain text", odd.total === 0);
const freeOnly = await admin.listUsers({ search: `Admincheck ${stamp}`, plan: "free", page: 1, limit: 10 });
report("plan filter 'free' includes the revoked user", freeOnly.total === 3);

// payments queue
const pay = await Payment.create({
  user: user._id, provider: "fake", planId: "monthly", days: 30, amountPaisa: 19_900,
  purchaseOrderId: `AC-${stamp}`, pidx: `ac${stamp}`, status: "review",
});
const queue = await admin.listAllPayments({ status: "attention", page: 1, limit: 100 });
report("a review payment appears in the attention queue", queue.items.some((p) => p.id === pay._id.toString()));
await admin.resolvePayment(boss._id.toString(), pay._id.toString(), "checked with Khalti, all fine", ip);
const queue2 = await admin.listAllPayments({ status: "attention", page: 1, limit: 100 });
report("a resolved payment leaves the queue", !queue2.items.some((p) => p.id === pay._id.toString()));
report("resolving twice is rejected", (await failure(admin.resolvePayment(boss._id.toString(), pay._id.toString(), "again please", ip))) === 400);

// stats and audit
const s = await admin.getStats();
report("stats returns numbers", typeof s.users.total === "number" && typeof s.revenue.last30DaysPaisa === "number");
const entries = await AuditLog.countDocuments({ admin: boss._id });
report("every action was audited (6 expected)", entries === 6, `(${entries})`);

// cleanup
await new Promise((r) => setTimeout(r, 500));
const inIds = () => mongoose.trusted({ $in: ids });
await AuditLog.deleteMany({ admin: inIds() });
await Payment.deleteMany({ user: inIds() });
await Notification.deleteMany({ user: inIds() });
await RefreshToken.deleteMany({ user: inIds() });
await User.deleteMany({ _id: inIds() });
await disconnectDB();