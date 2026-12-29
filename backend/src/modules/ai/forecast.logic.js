// historyTotals: totals (paisa) of previous full months that had spending
export function projectMonth({ spentPaisa, dayOfMonth, daysInMonth, historyTotals }) {
  const elapsed = Math.min(Math.max(dayOfMonth, 1), daysInMonth);
  const pace = Math.round((spentPaisa * daysInMonth) / elapsed);
  const history = historyTotals.length
    ? Math.round(historyTotals.reduce((a, b) => a + b, 0) / historyTotals.length)
    : null;

  // Trust the current pace more as the month goes on
  const weight = elapsed / daysInMonth;
  const blended = history == null ? pace : Math.round(weight * pace + (1 - weight) * history);

  let confidence = "low";
  if (historyTotals.length >= 2 && elapsed >= 7) confidence = "high";
  else if ((historyTotals.length >= 1 && elapsed >= 5) || elapsed >= 15) confidence = "medium";

  return {
    projectedPaisa: Math.max(blended, spentPaisa), // can never be below what is already spent
    pacePaisa: pace,
    historyAvgPaisa: history,
    confidence,
  };
}