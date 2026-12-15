import { env } from "../../config/env.js";

// User-supplied names go into HTML, so they must be escaped
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const layout = (title, body) => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
  <h2>${title}</h2>${body}
  <p style="color:#888;font-size:12px">If you didn't expect this email, you can ignore it.</p>
</div>`;

const button = (url, label) =>
  `<p><a href="${url}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${label}</a></p>`;

export function verifyEmailTemplate({ name, token }) {
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  return {
    subject: "Verify your email",
    text: `Hi ${name},\n\nVerify your email: ${url}\n\nThis link expires in 24 hours.`,
    html: layout("Verify your email", `<p>Hi ${esc(name)},</p>${button(url, "Verify email")}<p>This link expires in 24 hours.</p>`),
  };
}

export function resetPasswordTemplate({ name, token }) {
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  return {
    subject: "Reset your password",
    text: `Hi ${name},\n\nReset your password: ${url}\n\nThis link expires in 30 minutes.`,
    html: layout("Reset your password", `<p>Hi ${esc(name)},</p>${button(url, "Reset password")}<p>This link expires in 30 minutes.</p>`),
  };
}

export function accountExistsTemplate({ name }) {
  const url = `${env.APP_URL}/forgot-password`;
  return {
    subject: "You already have an account",
    text: `Hi ${name},\n\nSomeone tried to register with your email, but you already have an account. Log in, or reset your password here: ${url}`,
    html: layout("You already have an account", `<p>Hi ${esc(name)},</p><p>Someone tried to register with this email. You already have an account.</p>${button(url, "Reset password")}`),
  };
}

export function notificationTemplate({ name, title, message }) {
  const url = `${env.APP_URL}/dashboard`;
  return {
    subject: title,
    text: `Hi ${name},\n\n${message}\n\nOpen your dashboard: ${url}`,
    html: layout(esc(title), `<p>Hi ${esc(name)},</p><p>${esc(message)}</p>${button(url, "Open dashboard")}`),
  };
}