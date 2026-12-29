import { connectDB, disconnectDB } from "../config/db.js";
import { registerListeners } from "../events/listeners.js";
import { runRecurring } from "../jobs/recurring.job.js";
import { reconcilePayments } from "../jobs/reconcile.job.js";
import { runPlanJob } from "../jobs/plans.job.js";
import { runInsightsJob } from "../jobs/insights.job.js";

const jobs = {
  recurring: () => runRecurring(),
  reconcile: () => reconcilePayments(),
  plans: () => runPlanJob(),
  insights: () => runInsightsJob({ force: process.argv.includes("--force") }), // --force ignores the first-week rule
};

const name = process.argv[2];
if (!jobs[name]) {
  console.log(`Usage: npm run job:run -- <${Object.keys(jobs).join("|")}> [--force]`);
  process.exit(1);
}

await connectDB();
registerListeners();
console.log(await jobs[name]());
await new Promise((r) => setTimeout(r, 1500)); // let fire-and-forget emails and alerts finish
await disconnectDB();