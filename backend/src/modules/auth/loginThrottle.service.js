import crypto from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { LoginThrottle } from "./loginThrottle.model.js";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 10;

// The validator already lowercases emails
export const keyFor = (email) => crypto.createHash("sha256").update(email).digest("hex");

export async function assertNotLocked(email) {
  const row = await LoginThrottle.findOne({
    key: keyFor(email),
    expiresAt: mongoose.trusted({ $gt: new Date() }),
  }).lean();
  if (row && row.count >= MAX_FAILS) {
    throw new AppError("Too many failed attempts. Please try again in a few minutes.", 429, "LOGIN_LOCKED");
  }
}

// One atomic step: add 1 inside the current window, or start a new window at 1
export async function recordFailure(email) {
  const key = keyFor(email);
  const live = { $gt: [{ $ifNull: ["$expiresAt", new Date(0)] }, "$$NOW"] };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await LoginThrottle.collection.updateOne(
        { key },
        [
          {
            $set: {
              count: { $cond: [live, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
              expiresAt: { $cond: [live, "$expiresAt", { $dateAdd: { startDate: "$$NOW", unit: "millisecond", amount: WINDOW_MS } }] },
            },
          },
        ],
        { upsert: true },
      );
      return;
    } catch (err) {
      if (err.code !== 11000) throw err; // two first failures raced to create the row: retry
    }
  }
}

export const clearFailures = (email) => LoginThrottle.deleteOne({ key: keyFor(email) });