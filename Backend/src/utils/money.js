// 1000000 -> "Rs 10,000", 45050 -> "Rs 450.50"
export const formatRs = (paisa) =>
  "Rs " +
  (paisa / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paisa % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });