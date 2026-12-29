import { AppError } from "../utils/AppError.js";
import { User } from "../modules/users/user.model.js";

// The token's role can be up to 15 minutes old, so we ask the database every time
export async function requireAdmin(req, res, next) {
  const user = await User.findById(req.user.id).select("role status");
  if (!user || user.role !== "admin" || user.status !== "active") {
    return next(new AppError("Forbidden", 403));
  }
  next();
}