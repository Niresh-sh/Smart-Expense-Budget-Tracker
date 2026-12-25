import { AppError } from "../utils/AppError.js";
import { verifyAccessToken } from "../modules/auth/token.service.js";
import { User } from "../modules/users/user.model.js";

// A short cache keeps this to one small database read per user every 30 seconds
const CACHE_MS = 30_000;
const cache = new Map(); // userId -> { active, until }

async function isActive(userId) {
  const hit = cache.get(userId);
  if (hit && hit.until > Date.now()) return hit.active;
  const user = await User.findById(userId).select("status").lean();
  const active = user?.status === "active";
  if (cache.size > 5000) cache.clear(); // a simple bound
  cache.set(userId, { active, until: Date.now() + CACHE_MS });
  return active;
}

// Admin actions call this so a disable or enable takes effect at once in this process
export const forgetUser = (id) => cache.delete(String(id));

export async function authenticate(req, res, next) {
  const [scheme, token] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) throw new AppError("Authentication required", 401);

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    // The code lets the frontend know when to silently call /auth/refresh
    if (err.name === "TokenExpiredError") throw new AppError("Token expired", 401, "TOKEN_EXPIRED");
    throw new AppError("Invalid token", 401);
  }

  if (!(await isActive(payload.sub))) throw new AppError("Account is not active", 401, "ACCOUNT_INACTIVE");

  req.user = { id: payload.sub, role: payload.role };
  next();
}