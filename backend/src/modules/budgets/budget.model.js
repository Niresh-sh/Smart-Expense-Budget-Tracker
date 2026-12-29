import mongoose from "mongoose";

const budgetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    amountPaisa: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: "amountPaisa must be a whole number" },
    },
    period: { type: String, enum: ["monthly"], default: "monthly" },
  },
  { timestamps: true },
);

budgetSchema.index({ user: 1, category: 1 }, { unique: true });

export const Budget = mongoose.model("Budget", budgetSchema);