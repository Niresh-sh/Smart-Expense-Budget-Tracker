import { connectDB, disconnectDB } from "../config/db.js";
import { registerListeners } from "../events/listeners.js";
import { runRecurring } from "../jobs/recurring.job.js";

await connectDB();
registerListeners();
console.log(await runRecurring());
await new Promise((r) => setTimeout(r, 1500)); // let the fire-and-forget alerts finish
await disconnectDB();