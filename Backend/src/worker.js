import cron from "node-cron";
import { logger } from "./config/logger.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { registerListeners } from "./events/listeners.js";
import { runRecurring } from "./jobs/recurring.job.js";
import { reconcilePayments } from "./jobs/reconcile.job.js";
import { runPlanJob } from "./jobs/plans.job.js";
import { runInsightsJob } from "./jobs/insights.job.js";

await connectDB();
registerListeners(); // the worker also needs the budget-alert and anomaly listeners

// One failing job never stops the others, and a run is skipped while the previous one is still going
const running = new Set();
const safely = (name, fn) => async () => {
  if (running.has(name)) {
    logger.warn(`Job still running, skipping this tick: ${name}`);
    return;
  }
  running.add(name);
  try {
    await fn();
  } catch (err) {
    logger.error({ err }, `Job failed: ${name}`);
  } finally {
    running.delete(name);
  }
};

const recurring = safely("recurring", () => runRecurring());
const reconcile = safely("reconcile-payments", () => reconcilePayments());
const plans = safely("plans", () => runPlanJob());
const insights = safely("insights", () => runInsightsJob());

// Catch up after downtime, then follow the schedule (all in Nepal time)
await recurring();
await reconcile();

const tz = { timezone: "Asia/Kathmandu" };
const tasks = [
  cron.schedule("5 0 * * *", recurring, tz),
  cron.schedule("*/10 * * * *", reconcile, tz),
  cron.schedule("0 9 * * *", plans, tz),
  cron.schedule("0 6 * * *", insights, tz),
];
logger.info("Worker started");

const shutdown = async (signal) => {
  logger.info({ signal }, "Worker shutting down");
  tasks.forEach((t) => t.stop());
  await disconnectDB();
  process.exit(0);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));