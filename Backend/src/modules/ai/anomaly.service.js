import mongoose from "mongoose";
import { formatRs } from "../../utils/money.js";
import { Transaction } from "../transactions/transaction.model.js";
import { Category } from "../categories/category.model.js";
import { notify } from "../notifications/notification.service.js";
import { assessAnomaly } from "./anomaly.logic.js";

const DAY = 24 * 60 * 60 * 1000;

export async function checkAnomaly({ transactionId }) {
  if (!transactionId) return; // recurring transactions arrive without an id and are skipped

  const tx = await Transaction.findById(transactionId);
  if (!tx || tx.type !== "expense" || tx.source === "recurring") return;
  if (Date.now() - tx.date.getTime() > 14 * DAY) return; // don't alert about old backfilled data

  // What was normal for this category in the 90 days before this transaction?
  const history = await Transaction.find({
    user: tx.user,
    category: tx.category,
    type: "expense",
    _id: mongoose.trusted({ $ne: tx._id }),
    date: mongoose.trusted({ $gte: new Date(tx.date.getTime() - 90 * DAY), $lt: tx.date }),
  })
    .select("amountPaisa")
    .limit(200)
    .lean();

  const result = assessAnomaly(tx.amountPaisa, history.map((h) => h.amountPaisa));

  if (!result) {
    // The user may have corrected the amount: clear an old flag
    if (tx.anomaly?.flagged) {
      await Transaction.updateOne(
        { _id: tx._id },
        { $set: { "anomaly.flagged": false }, $unset: { "anomaly.medianPaisa": "", "anomaly.ratio": "" } },
      );
    }
    return;
  }

  await Transaction.updateOne(
    { _id: tx._id },
    { $set: { "anomaly.flagged": true, "anomaly.medianPaisa": result.medianPaisa, "anomaly.ratio": result.ratio } },
  );

  const cat = await Category.findById(tx.category).lean();
  const name = cat?.name ?? "a category";
  await notify(tx.user, {
    type: "anomaly",
    title: `Unusual expense: ${name}`,
    message: `${tx.description} (${formatRs(tx.amountPaisa)}) is about ${result.ratio}x your typical ${formatRs(result.medianPaisa)} in ${name}.`,
    data: { transactionId: tx._id.toString() },
    dedupeKey: `anomaly:${tx._id}`, // one alert per transaction, however often it is edited
    email: false, // in-app only: anomalies would be too noisy by email
  });
}

export async function listAnomalies(userId) {
  const items = await Transaction.find({ user: userId, "anomaly.flagged": true })
    .sort({ date: -1, _id: -1 })
    .limit(20)
    .populate("category", "name color")
    .lean();
  return items.map((t) => ({
    id: t._id.toString(),
    description: t.description,
    amountPaisa: t.amountPaisa,
    date: t.date,
    category: t.category && { id: t.category._id.toString(), name: t.category.name, color: t.category.color },
    medianPaisa: t.anomaly.medianPaisa,
    ratio: t.anomaly.ratio,
  }));
}