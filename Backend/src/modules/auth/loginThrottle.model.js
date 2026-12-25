import mongoose from "mongoose";

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // a hash of the email, never the email itself
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // old counters delete themselves

export const LoginThrottle = mongoose.model("LoginThrottle", schema);