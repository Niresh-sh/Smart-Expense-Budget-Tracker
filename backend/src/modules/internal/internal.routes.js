import crypto from "node:crypto";
import { Router } from "express";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { internalLimiter } from "../../middleware/rateLimit.js";
import { runRecurring } from "../../jobs/recurring.job.js";
import { reconcilePayments } from "../../jobs/reconcile.job.js";
import { runPlanJob } from "../../jobs/plans.job.js";
import { runInsightsJob } from "../../jobs/insights.job.js";

const router = Router();
router.use(internalLimiter);

const safeEqual = (a, b) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Without a JOBS_TOKEN these routes do not exist. With one, only the bearer token opens them.
router.use((req, res, next) => {
  if (!env.JOBS_TOKEN) return next(new AppError("Route not found", 404));
  const [scheme, token] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token || !safeEqual(token, env.JOBS_TOKEN)) return next(new AppError("Forbidden", 403));
  next();
});

const JOBS = {
  recurring: () => runRecurring(),
  reconcile: () => reconcilePayments(),
  plans: () => runPlanJob(),
  insights: () => runInsightsJob(),
};
const running = new Set();

router.post("/jobs/:name", async (req, res) => {
  const name = req.params.name;
  if (!Object.hasOwn(JOBS, name)) throw new AppError("Unknown job", 404);
  if (running.has(name)) return res.status(202).json({ job: name, status: "already running" });

  running.add(name);
  const run = JOBS[name]()
    .then((result) => {
      logger.info({ job: name, result }, "Scheduled job finished");
      return result;
    })
    .catch((err) => {
      logger.error({ err, job: name }, "Scheduled job failed");
      throw err;
    })
    .finally(() => running.delete(name));

  if (req.query.wait === "1") return res.json({ job: name, result: await run });
  run.catch(() => {}); // already logged above
  res.status(202).json({ job: name, status: "started" });
});

// Lets you confirm TRUST_PROXY_HOPS after deploying: the ip must be YOURS, not a platform address
router.get("/ip", (req, res) => {
  res.json({ ip: req.ip, forwardedFor: req.get("x-forwarded-for") ?? null, hops: env.TRUST_PROXY_HOPS });
});

export default router;