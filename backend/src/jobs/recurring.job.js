import mongoose from "mongoose";
import { logger } from "../config/logger.js";
import { formatRs } from "../utils/money.js";
import { bus } from "../events/bus.js";
import { User } from "../modules/users/user.model.js";
import { Transaction } from "../modules/transactions/transaction.model.js";
import { RecurringRule } from "../modules/recurring/recurring.model.js";
import { advance } from "../modules/recurring/recurring.logic.js";
import { notify } from "../modules/notifications/notification.service.js";

const MAX_CATCH_UP = 31; // never create more than this many records per rule per run

export async function runRecurring(now = new Date()) {
  const due = await RecurringRule.find({
    active: true,
    nextRunAt: mongoose.trusted({ $lte: now }),
  }).limit(500);

  let created = 0;

  for (const rule of due) {
    if (!(await User.exists({ _id: rule.user, status: "active" }))) continue;

    let guard = 0;
    while (rule.active && rule.nextRunAt <= now && guard++ < MAX_CATCH_UP) {
      const runAt = rule.nextRunAt;

      try {
        const tx = await Transaction.create({
          user: rule.user,
          type: rule.type,
          amountPaisa: rule.amountPaisa,
          category: rule.category,
          description: rule.description,
          date: runAt,
          source: "recurring",
          recurringRule: rule._id,
        });
        created++;

        bus.emit("transaction.changed", {
          userId: tx.user, categoryId: tx.category, type: tx.type, date: tx.date,
        });
        await notify(rule.user, {
          type: "recurring_created",
          title: "Recurring transaction added",
          message: `${rule.description} (${formatRs(rule.amountPaisa)}) was added automatically.`,
          data: { ruleId: rule._id.toString(), transactionId: tx._id.toString() },
          dedupeKey: `recurring:${rule._id}:${runAt.toISOString()}`,
        });
      } catch (err) {
        // 11000 = this occurrence already exists (a rerun): safe to skip and move on
        if (err.code !== 11000) {
          logger.error({ err, ruleId: rule._id }, "Recurring job failed for rule");
          break; // leave nextRunAt unchanged so the next run retries
        }
      }

      const next = advance(rule, runAt);
      rule.lastRunAt = runAt;
      rule.nextRunAt = next;
      if (rule.endDate && next > rule.endDate) rule.active = false;
      await rule.save();
    }
  }

  logger.info({ rulesProcessed: due.length, created }, "Recurring job finished");
  return { rulesProcessed: due.length, created };
}