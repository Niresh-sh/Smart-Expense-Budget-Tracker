import { AppError } from "../../utils/AppError.js";
import { logger } from "../../config/logger.js";
import { sendEmail } from "../../providers/email/index.js";
import { notificationTemplate } from "../../providers/email/templates.js";
import { User } from "../users/user.model.js";
import { Notification } from "./notification.model.js";

async function emailNotification(n) {
  try {
    const user = await User.findById(n.user);
    if (!user || user.status !== "active" || !user.emailVerified) return;
    if (user.preferences?.emailNotifications === false) return;
    await sendEmail({ to: user.email, ...notificationTemplate({ name: user.name, title: n.title, message: n.message }) });
    n.emailSentAt = new Date();
    await n.save();
  } catch (err) {
    logger.error({ err }, "Failed to send notification email");
  }
}

// Returns null if this exact notification (same dedupeKey) was already created
export async function notify(userId, { type, title, message, data = {}, dedupeKey, email = false }) {
  let n;
  try {
    n = await Notification.create({ user: userId, type, title, message, data, dedupeKey });
  } catch (err) {
    if (err.code === 11000) return null;
    throw err;
  }
  if (email) void emailNotification(n);
  return n;
}

export async function listNotifications(userId, { page, limit, unread }) {
  const filter = { user: userId };
  if (unread) filter.readAt = null;
  const [items, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export const unreadCount = (userId) => Notification.countDocuments({ user: userId, readAt: null });

export async function markRead(userId, id) {
  const n = await Notification.findOne({ _id: id, user: userId });
  if (!n) throw new AppError("Notification not found", 404);
  if (!n.readAt) {
    n.readAt = new Date();
    await n.save();
  }
  return n;
}

export const markAllRead = (userId) =>
  Notification.updateMany({ user: userId, readAt: null }, { readAt: new Date() });

export async function getPreferences(userId) {
  const user = await User.findById(userId);
  return { emailNotifications: user?.preferences?.emailNotifications ?? true };
}

export async function updatePreferences(userId, { emailNotifications }) {
  await User.updateOne({ _id: userId }, { "preferences.emailNotifications": emailNotifications });
  return { emailNotifications };
}