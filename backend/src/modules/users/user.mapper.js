import { effectiveTier } from "../billing/tier.js";

export const toPublicUser = (u) => ({
  id: u._id.toString(),
  name: u.name,
  email: u.email,
  role: u.role,
  emailVerified: u.emailVerified,
  plan: u.plan,
  createdAt: u.createdAt,
  preferences: { emailNotifications: u.preferences?.emailNotifications ?? true },
  plan: { tier: effectiveTier(u.plan), proUntil: u.plan?.proUntil ?? null },
}); 