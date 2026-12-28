import bcrypt from "bcryptjs";   
import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../users/user.model.js";
import { RefreshToken } from "./refreshToken.model.js";
import { signAccessToken, generateRefreshToken, hashToken } from "./token.service.js";
import { consumeAuthToken } from "./authToken.service.js";
import { sendVerificationEmail, sendPasswordResetEmail, sendAccountExistsEmail, sendPasswordChangedEmail } from "./auth.emails.js";
import { assertNotLocked, recordFailure, clearFailures } from "./loginThrottle.service.js";

const BCRYPT_COST = 12;

// Used when the email doesn't exist, so response time doesn't reveal that
const DUMMY_HASH = await bcrypt.hash("not-a-real-password", BCRYPT_COST);

export async function registerUser({ name, email, password }) {
  // Always hash first, so new and existing emails take the same time
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  const existing = await User.findOne({ email });
  if (existing) {
    void sendAccountExistsEmail(existing);
    return;
  }

  let user;
  try {
    // role is never taken from the client: the schema default ("user") applies
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    if (err.code === 11000) return; // lost a race with a parallel signup
    throw err;
  }
  void sendVerificationEmail(user);
}

export async function verifyCredentials(email, password) {
  await assertNotLocked(email); // the same answer whether or not the email has an account
  const user = await User.findOne({ email }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    await recordFailure(email);
    throw new AppError("Invalid email or password", 401);
  }
  await clearFailures(email);
  if (user.status !== "active") throw new AppError("Account is disabled", 403);
  if (!user.emailVerified) throw new AppError("Please verify your email first", 403, "EMAIL_NOT_VERIFIED");
  return user;
}

export async function issueSession(user, { family, meta = {} } = {}) {
  const refreshToken = generateRefreshToken();
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    family: family ?? crypto.randomUUID(),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
    userAgent: meta.userAgent?.slice(0, 255),
    ip: meta.ip,
  });
  return { accessToken: signAccessToken(user), refreshToken };
}

export async function rotateRefreshToken(rawToken, meta) {
  const tokenHash = hashToken(rawToken);

  // Atomic claim: only one request can flip revokedAt from null, so a token
  // can never be used twice. (Returns the document as it was before the update.)
  const claimed = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null },
    { revokedAt: new Date() },
  );

  if (!claimed) {
    // Unknown token, or a token that was already used: possible theft.
    const old = await RefreshToken.findOne({ tokenHash });
    if (old) {
      await RefreshToken.updateMany(
        { family: old.family, revokedAt: null },
        { revokedAt: new Date() },
      );
    }
    throw new AppError("Invalid refresh token", 401);
  }

  if (claimed.expiresAt < new Date()) throw new AppError("Invalid refresh token", 401);

  const user = await User.findById(claimed.user);
  if (!user || user.status !== "active") throw new AppError("Invalid refresh token", 401);

  return { user, ...(await issueSession(user, { family: claimed.family, meta })) };
}

export async function revokeRefreshToken(rawToken) {
  await RefreshToken.updateOne({ tokenHash: hashToken(rawToken), revokedAt: null }, { revokedAt: new Date() });
}

export async function verifyEmail(rawToken) {
  const userId = await consumeAuthToken(rawToken, "verify_email");
  await User.updateOne({ _id: userId }, { emailVerified: true });
}

export async function resendVerification(email) {
  const user = await User.findOne({ email });
  if (user && user.status === "active" && !user.emailVerified) void sendVerificationEmail(user);
}

export async function requestPasswordReset(email) {
  const user = await User.findOne({ email });
  if (user && user.status === "active") void sendPasswordResetEmail(user);
}

export async function resetPassword(rawToken, newPassword) {
  const userId = await consumeAuthToken(rawToken, "reset_password");
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  // Following the emailed link also proves they own the address
  await User.updateOne({ _id: userId }, { passwordHash, emailVerified: true });
  // Kill every session: whoever might have had access is signed out
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
  // Clear any login attempts for this user
  const owner = await User.findById(userId).select("email");
  if (owner) await clearFailures(owner.email); // a reset also lifts any lock
}

export async function changePassword(userId, currentPassword, newPassword, meta) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user || user.status !== "active") throw new AppError("Authentication required", 401);

  await assertNotLocked(user.email);
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    await recordFailure(user.email); // guessing here counts like guessing at login
    throw new AppError("Current password is incorrect", 400, "WRONG_PASSWORD");
  }
  await clearFailures(user.email);

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await user.save();
  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { revokedAt: new Date() }); // every device
  const session = await issueSession(user, { meta }); // this device stays signed in
  void sendPasswordChangedEmail(user);
  return session;
}

export const logoutAll = (userId) =>
  RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });