import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    provider: { type: String, default: "khalti" },
    planId: { type: String, enum: ["monthly", "yearly"], required: true },
    days: { type: Number, required: true },
    amountPaisa: { type: Number, required: true },
    purchaseOrderId: { type: String, required: true, unique: true },
    pidx: String,
    paymentUrl: String,
    expiresAt: Date,
    status: {
      type: String,
      enum: ["created", "pending", "completed", "canceled", "expired", "failed", "refunded", "review"],
      default: "created",
    },
    providerTransactionId: String,
    paidAt: Date,
    grantedAt: { type: Date, default: null }, // set exactly once, when Pro time was added
    proUntilAfter: Date,
    lastLookup: mongoose.Schema.Types.Mixed,
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolution: String,
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

paymentSchema.index({ pidx: 1 }, { unique: true, partialFilterExpression: { pidx: { $type: "string" } } });
paymentSchema.index({ user: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: 1 }); // used by the reconciliation job in 7c

export const Payment = mongoose.model("Payment", paymentSchema);