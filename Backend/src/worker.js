import cron from "node-cron";
import { logger } from "./config/logger.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { registerListeners } from "./events/listeners.js";
import { runRecurring } from "./jobs/recurring.job.js";

await connectDB();
registerListeners(); // the worker also needs the budget-alert listener

const safely = (name, fn) => async () => {
  try {
    await fn();
  } catch (err) {
    logger.error({ err }, `Job failed: ${name}`);
  }
};

// Run once at startup to catch up after downtime, then every day at 00:05 Nepal time
await safely("recurring", runRecurring)();
const task = cron.schedule("5 0 * * *", safely("recurring", runRecurring), { timezone: "Asia/Kathmandu" });
logger.info("Worker started");

const shutdown = async (signal) => {
  logger.info({ signal }, "Worker shutting down");
  task.stop();
  await disconnectDB();
  process.exit(0);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));