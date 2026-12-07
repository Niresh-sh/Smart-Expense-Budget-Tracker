// Nepal is UTC+5:45 all year (no daylight saving)
const NPT_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;


export const NPT_TZ = "+05:45"; // MongoDB accepts fixed offsets like this

// "2026-12" for the current month in Nepal time
export function currentMonth(now = new Date()) {
  const local = new Date(now.getTime() + NPT_OFFSET_MS);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

// start inclusive, end exclusive, as real UTC instants
export function monthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, 1) - NPT_OFFSET_MS),
    end: new Date(Date.UTC(y, m, 1) - NPT_OFFSET_MS),
  };
}

// addMonths("2026-12", -1) -> "2026-11",  addMonths("2026-12", 1) -> "2027-01"
export function addMonths(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}