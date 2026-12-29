import mongoose from "mongoose";

const recurringRuleSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amountPaisa: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: "amountPaisa must be a whole number" },
    },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    frequency: { type: String, enum: ["weekly", "monthly"], required: true },
    dayOfMonth: { type: Number, min: 1, max: 31, default: null }, // monthly rules only
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    nextRunAt: { type: Date, required: true },
    lastRunAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

recurringRuleSchema.index({ active: 1, nextRunAt: 1 }); // the worker's query

export const RecurringRule = mongoose.model("RecurringRule", recurringRuleSchema);