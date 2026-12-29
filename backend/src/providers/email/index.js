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

// 'Smart Tracker <me@example.com>' -> { name: 'Smart Tracker', email: 'me@example.com' }
export function parseSender(from) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: from.trim() };
}

async function sendViaBrevo({ to, subject, text, html }) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: parseSender(env.EMAIL_FROM),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200);
    throw new Error(`Brevo rejected the email (HTTP ${res.status}): ${body}`); // the API key is never part of this
  }
}

export async function sendEmail({ to, subject, text, html }) {
  if (env.BREVO_API_KEY) return sendViaBrevo({ to, subject, text, html });
  if (transporter) {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, text, html });
    return;
  }
  // Development fallback: print instead of sending. (Production requires a real provider.)
  logger.info({ to, subject }, "EMAIL (no provider configured, not sent)");
  if (env.NODE_ENV === "development") {
    console.log(`\n----- EMAIL TO ${to} -----\n${text}\n-------------------------\n`);
  }
}