import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { forgetUser } from "../../middleware/auth.js";
import { User } from "./user.model.js";
import { RefreshToken } from "../auth/refreshToken.model.js";
import { AuthToken } from "../auth/authToken.model.js";
import { LoginThrottle } from "../auth/loginThrottle.model.js";
import { assertNotLocked, recordFailure, clearFailures, keyFor } from "../auth/loginThrottle.service.js";
import { sendAccountDeletedEmail } from "../auth/auth.emails.js";
import { Category } from "../categories/category.model.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Budget } from "../budgets/budget.model.js";
import { RecurringRule } from "../recurring/recurring.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Insight } from "../ai/insight.model.js";
import { Payment } from "../billing/payment.model.js";
import { Usage } from "../billing/usage.model.js";

// Safe to run again if it was ever interrupted: every step is a delete or an idempotent update
export async function purgeAccount(userId) {
  const user = await User.findById(userId).select("email");

  // 1. Lock the account first, so nothing new can happen during the cleanup
  await User.updateOne({ _id: userId }, { status: "disabled" });
  forgetUser(userId);
  await RefreshToken.deleteMany({ user: userId });

  // 2. Payments: cancel unfinished ones, and keep every record for accounting without the link to a person
  await Payment.updateMany({ user: userId, status: mongoose.trusted({ $in: ["created", "pending"] }) }, { status: "canceled" });
  await Payment.updateMany({ user: userId }, { user: null });

  // 3. Everything else the person created
  await Promise.all([
    Transaction.deleteMany({ user: userId }),
    Budget.deleteMany({ user: userId }),
    RecurringRule.deleteMany({ user: userId }),
    Notification.deleteMany({ user: userId }),
    Insight.deleteMany({ user: userId }),
    Usage.deleteMany({ user: userId }),
    AuthToken.deleteMany({ user: userId }),
    Category.deleteMany({ user: userId }), // custom categories only: system ones have no user
  ]);
  if (user) await LoginThrottle.deleteOne({ key: keyFor(user.email) });

  // 4. The account itself, last
  await User.deleteOne({ _id: userId });
  logger.info({ userId: String(userId) }, "Account deleted"); // the id only, never the email
}

export async function deleteAccountWithPassword(userId, password) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) throw new AppError("Account not found", 404);
  if (user.role === "admin") throw new AppError("Admin accounts can't be deleted here. Ask another admin.", 403);

  await assertNotLocked(user.email);
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    await recordFailure(user.email);
    throw new AppError("Password is incorrect", 400, "WRONG_PASSWORD");
  }
  await clearFailures(user.email);

  const { email, name } = user;
  await purgeAccount(user._id);
  void sendAccountDeletedEmail({ email, name });
}