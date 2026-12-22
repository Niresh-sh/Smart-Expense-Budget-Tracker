import { AppError } from "../../utils/AppError.js";
import { currentMonth } from "../../utils/month.js";
import { Insight } from "./insight.model.js";
import { computeInsightStats } from "./insight.stats.js";
import { buildFacts } from "./insight.facts.js";
import { writeNarrative } from "./insight.narrative.js";

const PARTIAL_TTL_MS = 6 * 60 * 60 * 1000; // the current month can refresh every 6 hours

const toDto = (i) => ({
  period: i.period,
  partial: i.partial,
  narrative: i.narrative,
  source: i.source,
  generatedAt: i.generatedAt,
});

export async function getInsight(userId, month) {
  const i = await Insight.findOne({ user: userId, period: month }).lean();
  return i ? toDto(i) : null;
}

export async function generateInsight(userId, month) {
  const now = currentMonth();
  if (month > now) throw new AppError("Cannot generate an insight for a future month", 400);
  const partial = month === now;

  // Past months are generated once. The current month is reused for 6 hours.
  const existing = await Insight.findOne({ user: userId, period: month });
  if (existing && (!partial || Date.now() - existing.generatedAt.getTime() < PARTIAL_TTL_MS)) {
    return toDto(existing);
  }

  const stats = await computeInsightStats(userId, month);
  if (stats.transactionCount === 0) throw new AppError("No transactions in that month", 400);

  const narrative = await writeNarrative(buildFacts(stats, month, partial));

  try {
    const doc = await Insight.findOneAndUpdate(
      { user: userId, period: month },
      { $set: { partial, narrative: narrative.text, source: narrative.source, model: narrative.model, generatedAt: new Date() } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    return toDto(doc);
  } catch (err) {
    if (err.code === 11000) return getInsight(userId, month); // a double-click raced us: use the winner
    throw err;
  }
}