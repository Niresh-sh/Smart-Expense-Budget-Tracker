import mongoose from "mongoose";

const auditSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true }, // user.disable, user.enable, plan.grant, plan.revoke, payment.resolve, payment.recheck
    targetUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    targetPayment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },
    reason: String,
    details: mongoose.Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditSchema.index({ createdAt: -1 });
auditSchema.index({ targetUser: 1, createdAt: -1 });

export const AuditLog = mongoose.model("AuditLog", auditSchema);