import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/auth.js";
import { authLimiter, registerLimiter, emailLimiter } from "../../middleware/rateLimit.js";
import { requireTrustedOrigin } from "../../middleware/origin.js";
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  emailOnlySchema,
  resetPasswordSchema,
  changePasswordSchema,
} from "./auth.validator.js";
import {
  register,
  login,
  refresh,
  logout,
  me,
  verifyEmailHandler,
  resendVerificationHandler,
  forgotPasswordHandler,
  resetPasswordHandler,
  changePasswordHandler,
  logoutAllHandler,
} from "./auth.controller.js";

const router = Router();
router.use(requireTrustedOrigin);
router.post("/register", registerLimiter, validate({ body: registerSchema }), register);
router.post("/login", authLimiter, validate({ body: loginSchema }), login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", authenticate, me);

router.post("/verify-email", authLimiter, validate({ body: verifyEmailSchema }), verifyEmailHandler);
router.post("/resend-verification", emailLimiter, validate({ body: emailOnlySchema }), resendVerificationHandler);
router.post("/forgot-password", emailLimiter, validate({ body: emailOnlySchema }), forgotPasswordHandler);
router.post("/reset-password", authLimiter, validate({ body: resetPasswordSchema }), resetPasswordHandler);
router.post("/change-password", authenticate, authLimiter, validate({ body: changePasswordSchema }), changePasswordHandler);
router.post("/logout-all", authenticate, logoutAllHandler);

export default router;