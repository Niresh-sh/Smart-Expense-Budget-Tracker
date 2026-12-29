const MIN_HISTORY = 5; // need enough past transactions to know what "normal" is
const MIN_AMOUNT_PAISA = 50_000; // Rs 500: small purchases are never "unusual"
const MIN_RATIO = 2; // must be at least 2x the typical amount
const Z_THRESHOLD = 3.5; // standard cutoff for the modified z-score

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// Returns null when the amount looks normal
export function assessAnomaly(amountPaisa, historyAmounts) {
  if (historyAmounts.length < MIN_HISTORY || amountPaisa < MIN_AMOUNT_PAISA) return null;

  const med = median(historyAmounts);
  if (med <= 0) return null;
  const ratio = amountPaisa / med;
  if (ratio < MIN_RATIO) return null;

  const mad = median(historyAmounts.map((a) => Math.abs(a - med)));
  if (mad === 0) {
    // History is nearly identical every time, so use a plain multiple instead
    if (ratio < 3) return null;
  } else {
    const score = (0.6745 * (amountPaisa - med)) / mad;
    if (score < Z_THRESHOLD) return null;
  }
  return { medianPaisa: Math.round(med), ratio: Math.round(ratio * 10) / 10 };
}