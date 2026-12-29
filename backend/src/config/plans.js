// Limits use Infinity for "no limit". Prices are integer paisa.
export const PLANS = {
  free: {
    name: "Free",
    limits: { transactionsPerMonth: 100, budgets: 5, recurringRules: 3, aiParsesPerDay: 5, insightsPerMonth: 3 },
  },
  pro: {
    name: "Pro",
    limits: { transactionsPerMonth: Infinity, budgets: Infinity, recurringRules: 30, aiParsesPerDay: 50, insightsPerMonth: Infinity },
  },
};

export const PRO_PRICES = [
  { id: "monthly", months: 1, days: 30, pricePaisa: 19_900 }, // Rs 199
  { id: "yearly", months: 12, days: 365, pricePaisa: 199_900 }, // Rs 1,999
];

// Infinity cannot be sent as JSON, so unlimited becomes null
export const publicLimits = (limits) =>
  Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, Number.isFinite(v) ? v : null]));