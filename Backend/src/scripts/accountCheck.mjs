import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Category } from "../modules/categories/category.model.js";
import { Transaction } from "../modules/transactions/transaction.model.js";
import { Budget } from "../modules/budgets/budget.model.js";
import { RecurringRule } from "../modules/recurring/recurring.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Insight } from "../modules/ai/insight.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { Usage } from "../modules/billing/usage.model.js";
import { RefreshToken } from "../modules/auth/refreshToken.model.js";
import { AuthToken } from "../modules/auth/authToken.model.js";
import { LoginThrottle } from "../modules/auth/loginThrottle.model.js";
import { keyFor } from "../modules/auth/loginThrottle.service.js";
import { changePassword, logoutAll, verifyCredentials } from "../modules/auth/auth.service.js";
import { purgeAccount } from "../modules/users/account.service.js";
import { buildExport } from "../modules/users/export.service.js";

await connectDB();
const stamp = Date.now();
const report = (name, ok, detail = "") => console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
const failure = async (p) => {
  try { await p; return null; } catch (e) { return e.code ?? e.status ?? "error"; }
};

const OLD = "OldPass#123";
const NEW = "NewPass#456";
const mk = async (tag) =>
  User.create({ name: `Acct ${tag}`, email: `acct-${tag}-${stamp}@example.com`, passwordHash: await bcrypt.hash(OLD, 4), emailVerified: true });

const a = await mk("a");
const b = await mk("b");

async function fill(u, tag) {
  const cat = await Category.create({ user: u._id, name: `Pets ${tag} ${stamp}`, type: "expense" });
  await Transaction.create({ user: u._id, type: "expense", amountPaisa: 45_000, category: cat._id, description: `Lunch ${tag}`, date: new Date() });
  await Transaction.create({ user: u._id, type: "expense", amountPaisa: 12_500, category: cat._id, description: `Taxi ${tag}`, date: new Date() });
  await Budget.create({ user: u._id, category: cat._id, amountPaisa: 100_000 });
  await RecurringRule.create({ user: u._id, type: "expense", amountPaisa: 1_000, category: cat._id, description: "Rule", frequency: "monthly", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date() });
  await Notification.create({ user: u._id, type: "system", title: "t", message: "m" });
  await Insight.create({ user: u._id, period: "2026-11", narrative: "n", source: "template", generatedAt: new Date() });
  await Usage.create({ user: u._id, metric: "ai_parse", period: "2026-12-25", count: 1 });
  await RefreshToken.create({ user: u._id, tokenHash: `rt-${tag}-${stamp}`, family: "f", expiresAt: new Date(Date.now() + 86_400_000) });
  await AuthToken.create({ user: u._id, type: "verify_email", tokenHash: `at-${tag}-${stamp}`, expiresAt: new Date(Date.now() + 86_400_000) });
  await Payment.create({ user: u._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `AC-done-${tag}-${stamp}`, pidx: `acdone${tag}${stamp}`, status: "completed", paidAt: new Date(), grantedAt: new Date() });
  await Payment.create({ user: u._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `AC-pend-${tag}-${stamp}`, pidx: `acpend${tag}${stamp}`, status: "pending" });
}
await fill(a, "a");
await fill(b, "b");
const countFor = async (u) => ({
  tx: await Transaction.countDocuments({ user: u._id }),
  budgets: await Budget.countDocuments({ user: u._id }),
  rules: await RecurringRule.countDocuments({ user: u._id }),
  notes: await Notification.countDocuments({ user: u._id }),
  insights: await Insight.countDocuments({ user: u._id }),
  usage: await Usage.countDocuments({ user: u._id }),
  tokens: (await RefreshToken.countDocuments({ user: u._id })) + (await AuthToken.countDocuments({ user: u._id })),
  cats: await Category.countDocuments({ user: u._id }),
});

// ---- export ----
const exp = await buildExport(a._id);
const text = JSON.stringify(exp);
report("export contains the user's own data", exp.transactions.length === 2 && exp.profile.email === a.email);
report("export has no hash, token or other user's data", !/passwordHash|tokenHash|rt-a|\$2[aby]\$/.test(text) && !text.includes("Lunch b"));
report("export shows amounts in paisa and rupees", exp.transactions.some((t) => t.amountPaisa === 45_000 && t.amount === 450));

// ---- change password ----
await RefreshToken.create({ user: a._id, tokenHash: `rt-device2-${stamp}`, family: "g", expiresAt: new Date(Date.now() + 86_400_000) });
report("wrong current password is refused", (await failure(changePassword(a._id.toString(), "Wrong#999", NEW, {}))) === "WRONG_PASSWORD");
const session = await changePassword(a._id.toString(), OLD, NEW, { ip: "127.0.0.1" });
report("change returns a fresh session", Boolean(session.accessToken && session.refreshToken));
report("all older sessions were revoked", (await RefreshToken.countDocuments({ user: a._id, tokenHash: mongoose.trusted({ $in: [`rt-a-${stamp}`, `rt-device2-${stamp}`] }), revokedAt: null })) === 0);
report("the new password works", (await verifyCredentials(a.email, NEW))._id.equals(a._id));
report("the old password no longer works", (await failure(verifyCredentials(a.email, OLD))) !== null);
await logoutAll(a._id.toString());
report("sign out everywhere revokes the new session too", (await RefreshToken.countDocuments({ user: a._id, revokedAt: null })) === 0);

// ---- delete ----
await LoginThrottle.updateOne({ key: keyFor(a.email) }, { $set: { count: 1, expiresAt: new Date(Date.now() + 60_000) } }, { upsert: true });
await purgeAccount(a._id);
const gone = await countFor(a);
report("all of the user's data is gone", Object.values(gone).every((n) => n === 0), JSON.stringify(gone));
report("the account itself is gone", (await User.findById(a._id)) === null);
report("the login counter is gone", (await LoginThrottle.countDocuments({ key: keyFor(a.email) })) === 0);
const kept = await Payment.find({ purchaseOrderId: `AC-done-a-${stamp}` });
const canceled = await Payment.find({ purchaseOrderId: `AC-pend-a-${stamp}` });
report("a completed payment is kept, anonymised", kept.length === 1 && kept[0].user === null && kept[0].status === "completed");
report("an unfinished payment is canceled and anonymised", canceled.length === 1 && canceled[0].user === null && canceled[0].status === "canceled");
const stillB = await countFor(b);
report("another user's data is untouched", stillB.tx === 2 && stillB.budgets === 1 && stillB.cats === 1, JSON.stringify(stillB));
report("deleting twice is harmless", (await failure(purgeAccount(a._id))) === null);

// ---- cleanup ----
await new Promise((r) => setTimeout(r, 500));
await purgeAccount(b._id);
await Payment.deleteMany({ purchaseOrderId: mongoose.trusted({ $in: [`AC-done-a-${stamp}`, `AC-pend-a-${stamp}`, `AC-done-b-${stamp}`, `AC-pend-b-${stamp}`] }) });
await disconnectDB();