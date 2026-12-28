import { logger } from "../../config/logger.js";
import { sendEmail } from "../../providers/email/index.js";
import {
  verifyEmailTemplate,
  resetPasswordTemplate,
  accountExistsTemplate,
  passwordChangedTemplate,
  accountDeletedTemplate,
} from "../../providers/email/templates.js";
import { createAuthToken } from "./authToken.service.js";

const HOUR = 60 * 60 * 1000;

export async function sendVerificationEmail(user) {
  try {
    const token = await createAuthToken(user._id, "verify_email", 24 * HOUR);
    if (!token) return; // cooldown: one was just sent
    await sendEmail({ to: user.email, ...verifyEmailTemplate({ name: user.name, token }) });
  } catch (err) {
    logger.error({ err }, "Failed to send verification email");
  }
}

export async function sendPasswordResetEmail(user) {
  try {
    const token = await createAuthToken(user._id, "reset_password", 0.5 * HOUR);
    if (!token) return;
    await sendEmail({ to: user.email, ...resetPasswordTemplate({ name: user.name, token }) });
  } catch (err) {
    logger.error({ err }, "Failed to send password reset email");
  }
}

export async function sendAccountExistsEmail(user) {
  try {
    await sendEmail({ to: user.email, ...accountExistsTemplate({ name: user.name }) });
  } catch (err) {
    logger.error({ err }, "Failed to send account-exists email");
  }
}

export async function sendPasswordChangedEmail(user) {
  try {
    await sendEmail({ to: user.email, ...passwordChangedTemplate({ name: user.name }) });
  } catch (err) {
    logger.error({ err }, "Failed to send password-changed email");
  }
}

export async function sendAccountDeletedEmail({ email, name }) {
  try {
    await sendEmail({ to: email, ...accountDeletedTemplate({ name }) });
  } catch (err) {
    logger.error({ err }, "Failed to send account-deleted email");
  }
}