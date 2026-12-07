import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { AuthToken } from "./authToken.model.js";
import { generateOpaqueToken, hashToken } from "./token.service.js";

const COOLDOWN_MS = 60 * 1000;

// Returns the raw token, or null if one was issued less than a minute ago
export async function createAuthToken(userId, type, ttlMs) {
  const recent = await AuthToken.findOne({
    user: userId,
    type,
    usedAt: null,
    createdAt: mongoose.trusted({ $gt: new Date(Date.now() - COOLDOWN_MS) }),
  });
  if (recent) return null;

  await AuthToken.deleteMany({ user: userId, type }); // only the newest link works
  const raw = generateOpaqueToken();
  await AuthToken.create({
    user: userId,
    type,
    tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return raw;
}

// Atomic: of two simultaneous requests with the same token, only one wins
export async function consumeAuthToken(raw, type) {
  const doc = await AuthToken.findOneAndUpdate(
    {
      tokenHash: hashToken(raw),
      type,
      usedAt: null,
      expiresAt: mongoose.trusted({ $gt: new Date() }),
    },
    { usedAt: new Date() },
  );
  if (!doc) throw new AppError("Invalid or expired token", 400);
  return doc.user;
}