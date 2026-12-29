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

// Calendar parts of an instant, as seen in Nepal
export function nptParts(date) {
  const l = new Date(date.getTime() + NPT_OFFSET_MS);
  return { y: l.getUTCFullYear(), m: l.getUTCMonth() + 1, d: l.getUTCDate() };
}

// Midnight (00:00) in Nepal on a given calendar date, as a UTC instant
export const nptDate = (y, m, d) => new Date(Date.UTC(y, m - 1, d) - NPT_OFFSET_MS);

export function todayNpt(now = new Date()) {
  const { y, m, d } = nptParts(now);
  return nptDate(y, m, d);
}

// "2026-12-15" -> Nepal midnight of that date
export function dateOnlyToNpt(s) {
  const [y, m, d] = s.split("-").map(Number);
  return nptDate(y, m, d);
}

// Same day next month; a 31st becomes the 30th, 28th or 29th in short months
export function nextMonthly(date, dayOfMonth) {
  const { y, m } = nptParts(date);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const daysInMonth = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return nptDate(ny, nm, Math.min(dayOfMonth, daysInMonth));
}

export function daysInMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Today's day number in Nepal time (1 to 31)
export const dayOfMonthNpt = (date = new Date()) => nptParts(date).d;

const pad2 = (n) => String(n).padStart(2, "0");

// Today's date in Nepal as "2026-12-22"
export function todayNptString(now = new Date()) {
  const { y, m, d } = nptParts(now);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function addDaysToDateString(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 0 = Sunday ... 6 = Saturday
export const weekdayOf = (dateStr) => new Date(`${dateStr}T00:00:00Z`).getUTCDay();