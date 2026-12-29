import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { monthSchema } from "../../utils/validators.js";
import { aiLimiter, parseLimiter } from "../../middleware/rateLimit.js";
import {
  forecast,
  anomalies,
  getInsightHandler,
  generateInsightHandler,
  parseHandler,
  status,
} from "./ai.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/forecast",
  validate({ query: z.object({ month: monthSchema.optional() }) }),
  forecast,
);
router.get("/anomalies", anomalies);
router.get(
  "/insights",
  validate({ query: z.object({ month: monthSchema }) }),
  getInsightHandler,
);
router.get("/status", status);
router.post(
  "/insights/generate",
  aiLimiter,
  validate({ body: z.object({ month: monthSchema }) }),
  generateInsightHandler,
);
router.post(
  "/parse-transaction",
  parseLimiter,
  validate({ body: z.object({ text: z.string().trim().min(3).max(200) }) }),
  parseHandler,
);

export default router;
