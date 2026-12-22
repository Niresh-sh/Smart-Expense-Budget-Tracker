import mongoose from "mongoose";

const usageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    metric: { type: String, enum: ["ai_parse", "insight"], required: true },
    period: { type: String, required: true }, // "2026-12-22" for daily, "2026-12" for monthly
    count: { type: Number, default: 0 },
  },
  { timestamps: true },
);

usageSchema.index({ user: 1, metric: 1, period: 1 }, { unique: true });
usageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 }); // old counters clean themselves up

export const Usage = mongoose.model("Usage", usageSchema);