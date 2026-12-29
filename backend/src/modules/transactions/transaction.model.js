import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amountPaisa: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: "amountPaisa must be a whole number" },
    },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    date: { type: Date, required: true },
    source: { type: String, enum: ["manual", "ai", "recurring"], default: "manual" },
    recurringRule: { type: mongoose.Schema.Types.ObjectId, ref: "RecurringRule", default: null },
        anomaly: {
      flagged: { type: Boolean, default: false },
      medianPaisa: Number,
      ratio: Number,
    },
  },
  { timestamps: true },
);

transactionSchema.index({ user: 1, date: -1 });
transactionSchema.index({ user: 1, category: 1, date: -1 });
transactionSchema.index(
  { recurringRule: 1, date: 1 },
  { unique: true, partialFilterExpression: { recurringRule: { $type: "objectId" } } },
);

export const Transaction = mongoose.model("Transaction", transactionSchema);