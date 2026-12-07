export const toPublicUser = (u) => ({
  id: u._id.toString(),
  name: u.name,
  email: u.email,
  role: u.role,
  emailVerified: u.emailVerified,
  plan: u.plan,
  createdAt: u.createdAt,
});