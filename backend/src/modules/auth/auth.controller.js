import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../users/user.model.js";
import { toPublicUser } from "../users/user.mapper.js";
import {
  registerUser,
  verifyCredentials,
  issueSession,
  rotateRefreshToken,
  revokeRefreshToken,
  verifyEmail,
  resendVerification,
  requestPasswordReset,
  resetPassword,
  changePassword,
  logoutAll,
} from "./auth.service.js";

const COOKIE_NAME = "refreshToken";

const cookieBase = {
  httpOnly: true,
  secure: env.NODE_ENV === "production" || env.COOKIE_SAMESITE === "none",
  sameSite: env.COOKIE_SAMESITE,
  path: "/api/v1/auth", // the browser only sends it to auth endpoints
};

const setRefreshCookie = (res, token) =>
  res.cookie(COOKIE_NAME, token, {
    ...cookieBase,
    maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  });

const clearRefreshCookie = (res) => res.clearCookie(COOKIE_NAME, cookieBase);

const meta = (req) => ({ userAgent: req.get("user-agent"), ip: req.ip });

export async function register(req, res) {
  await registerUser(req.valid.body);
  res.status(202).json({
    message: "If this email can be registered, we've sent instructions to it. Check your inbox.",
  });
}

export async function login(req, res) {
  const { email, password } = req.valid.body;
  const user = await verifyCredentials(email, password);
  const { accessToken, refreshToken } = await issueSession(user, { meta: meta(req) });
  setRefreshCookie(res, refreshToken);
  res.json({ user: toPublicUser(user), accessToken });
}

export async function refresh(req, res) {
  const raw = req.cookies?.[COOKIE_NAME];
  if (!raw) throw new AppError("No refresh token", 401);
  try {
    const { user, accessToken, refreshToken } = await rotateRefreshToken(raw, meta(req));
    setRefreshCookie(res, refreshToken);
    res.json({ user: toPublicUser(user), accessToken });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  const raw = req.cookies?.[COOKIE_NAME];
  if (raw) await revokeRefreshToken(raw);
  clearRefreshCookie(res);
  res.status(204).end();
}

export async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user || user.status !== "active") throw new AppError("Authentication required", 401);
  res.json({ user: toPublicUser(user) });
}

const GENERIC = { message: "If an account exists for that email, we've sent instructions to it." };

export async function verifyEmailHandler(req, res) {
  await verifyEmail(req.valid.body.token);
  res.json({ message: "Email verified. You can now log in." });
}

export async function resendVerificationHandler(req, res) {
  await resendVerification(req.valid.body.email);
  res.json(GENERIC);
}

export async function forgotPasswordHandler(req, res) {
  await requestPasswordReset(req.valid.body.email);
  res.json(GENERIC);
}

export async function resetPasswordHandler(req, res) {
  await resetPassword(req.valid.body.token, req.valid.body.password);
  res.json({ message: "Password updated. Please log in again." });
}

export async function changePasswordHandler(req, res) {
  const { currentPassword, password } = req.valid.body;
  const { accessToken, refreshToken } = await changePassword(req.user.id, currentPassword, password, meta(req));
  setRefreshCookie(res, refreshToken);
  res.json({ accessToken });
}

export async function logoutAllHandler(req, res) {
  await logoutAll(req.user.id);
  clearRefreshCookie(res);
  res.status(204).end();
}