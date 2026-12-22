import mongoose from "mongoose";

const insightSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    period: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    partial: { type: Boolean, default: false },
    narrative: { type: String, required: true, maxlength: 1000 },
    source: { type: String, enum: ["ai", "template"], required: true },
    model: String,
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

insightSchema.index({ user: 1, period: 1 }, { unique: true });

export const Insight = mongoose.model("Insight", insightSchema);