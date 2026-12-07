import { AppError } from "../utils/AppError.js";
import { verifyAccessToken } from "../modules/auth/token.service.js";

export function authenticate(req, res, next) {
  const [scheme, token] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return next(new AppError("Authentication required", 401));
  }
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    // The code lets the frontend know when to silently call /auth/refresh
    if (err.name === "TokenExpiredError") {
      return next(new AppError("Token expired", 401, "TOKEN_EXPIRED"));
    }
    next(new AppError("Invalid token", 401));
  }
}