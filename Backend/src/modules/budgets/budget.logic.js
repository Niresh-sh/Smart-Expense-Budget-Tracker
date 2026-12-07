export const THRESHOLDS = [80, 100];

// All amounts are integer paisa. Comparing spent*100 against budget*percent
// avoids fractions and rounding mistakes.
export function levelFor(spentPaisa, budgetPaisa) {
  if (spentPaisa * 100 >= budgetPaisa * 100) return "exceeded";
  if (spentPaisa * 100 >= budgetPaisa * 80) return "warning";
  return "ok";
}

export const percentUsed = (spentPaisa, budgetPaisa) =>
  Math.floor((spentPaisa * 100) / budgetPaisa);

// Which thresholds did a new transaction just push the category over?
// (Used later to send exactly one alert per threshold.)
export function crossedThresholds(spentBefore, spentAfter, budgetPaisa) {
  return THRESHOLDS.filter(
    (t) => spentBefore * 100 < budgetPaisa * t && spentAfter * 100 >= budgetPaisa * t,
  );
}