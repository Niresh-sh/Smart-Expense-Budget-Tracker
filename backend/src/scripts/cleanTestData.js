import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { RefreshToken } from "../modules/auth/refreshToken.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { AuditLog } from "../modules/admin/audit.model.js";

await connectDB();

const users = await User.find({ email: /^(admincheck|jobs|billing-check)-.+@example\.com$/ }).select("_id email");
const ids = users.map((u) => u._id);
console.log(`Found ${users.length} test users`);

if (ids.length) {
  const inIds = () => mongoose.trusted({ $in: ids });
  console.log({
    auditByAdmin: (await AuditLog.deleteMany({ admin: inIds() })).deletedCount,
    auditByTarget: (await AuditLog.deleteMany({ targetUser: inIds() })).deletedCount,
    payments: (await Payment.deleteMany({ user: inIds() })).deletedCount,
    notifications: (await Notification.deleteMany({ user: inIds() })).deletedCount,
    sessions: (await RefreshToken.deleteMany({ user: inIds() })).deletedCount,
    users: (await User.deleteMany({ _id: inIds() })).deletedCount,
  });
}
await disconnectDB();