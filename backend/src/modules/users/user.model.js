import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false }, // never returned by default
    role: { type: String, enum: ["user", "admin"], default: "user" },
    status: { type: String, enum: ["active", "disabled"], default: "active" },
    emailVerified: { type: Boolean, default: false },
    plan: {
      tier: { type: String, enum: ["free", "pro"], default: "free" },
      proUntil: { type: Date, default: null },
    },
    preferences: {
      emailNotifications: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);