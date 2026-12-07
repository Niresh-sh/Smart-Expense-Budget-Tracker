import nodemailer from "nodemailer";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null;

export async function sendEmail({ to, subject, text, html }) {
  if (!transporter) {
    // Development fallback: print instead of sending. (Production requires SMTP.)
    logger.info({ to, subject, text }, "EMAIL (SMTP not configured, not sent)");
    return;
  }
  await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, text, html });
}