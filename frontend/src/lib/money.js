// "450" -> 45000, "450.5" -> 45050, "1,200.25" -> 120025. Returns null if invalid.
// Works on the text, never with floating-point math, so there is no rounding error.
export function toPaisa(value) {
  const s = String(value).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [rupees, paisa = ""] = s.split(".");
  return Number(rupees) * 100 + Number(paisa.padEnd(2, "0"));
}

// 45000 -> "Rs 450", 45050 -> "Rs 450.50"
export const formatRs = (paisa) =>
  "Rs " +
  (paisa / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paisa % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });

  // 45000 -> "450", 45050 -> "450.50" (for pre-filling an edit form)
export const fromPaisa = (paisa) => (paisa / 100).toFixed(2).replace(/\.00$/, "");