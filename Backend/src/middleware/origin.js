import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

// Browsers always send Origin on cross-site POSTs. Reject any that isn't one of our frontends.
// Tools like curl send no Origin and pass, which is fine: CSRF only matters for browsers.
export function requireTrustedOrigin(req, res, next) {
  const origin = req.get("origin");
  if (origin && !env.CLIENT_ORIGINS.includes(origin)) return next(new AppError("Forbidden", 403));
  next();
}