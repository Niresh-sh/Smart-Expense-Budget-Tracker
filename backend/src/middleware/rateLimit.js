import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

const base = {
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later" },
  // Tests make hundreds of requests from one address. A test can switch limits on with TEST_RATE_LIMITS=1.
  skip: () => env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "1",
};

// Every route: generous, stops scripts hammering the API
export const globalLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 300 });

// Login, register, password reset: strict, stops brute force
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
});

// Account creation: cap per IP, counting successes too (stops signup spam)
export const registerLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 10 });

// Anything that triggers an email: counts every request, successful or not
export const emailLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 5 });

// AI generation: capped per user, since every call can cost money
export const aiLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => req.user.id,
});

export const parseLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => req.user.id,
});

export const checkoutLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 10, keyGenerator: (req) => req.user.id });
export const verifyLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 60, keyGenerator: (req) => req.user.id });
export const adminLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 300, keyGenerator: (req) => req.user.id });
export const accountLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 10, keyGenerator: (req) => req.user.id });
export const internalLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 120 });