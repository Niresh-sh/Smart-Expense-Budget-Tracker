import { bus } from "./bus.js";
import { logger } from "../config/logger.js";
import { checkBudgetAlerts } from "../modules/budgets/budget.alerts.js";
import { checkAnomaly } from "../modules/ai/anomaly.service.js";


let registered = false;

export function registerListeners() {
  if (registered) return;
  registered = true;

  // A failing listener must never break the request that triggered it
  bus.on("transaction.changed", (payload) => {
    checkBudgetAlerts(payload).catch((err) => logger.error({ err }, "Budget alert check failed"));
     checkAnomaly(payload).catch((err) => logger.error({ err }, "Anomaly check failed"));
  });
}