const TZ = "Asia/Kathmandu";
const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

// A date as "2026-12-14" in Nepal time (what <input type="date"> uses)
export const toDateInput = (d = new Date()) => ymd.format(new Date(d));
export const currentMonth = () => toDateInput().slice(0, 7);

// "2026-12-14" -> Nepal midnight, as the API expects
export const nptStart = (dateStr) => `${dateStr}T00:00:00+05:45`;

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function addMonths(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const monthDate = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1));
};
export const monthLabel = (ym) =>
  monthDate(ym).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const shortMonth = (ym) =>
  monthDate(ym).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });

export const displayDate = (d) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });

export function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days} d ago`;
  return displayDate(d);
}

// Whole days from now until a date, rounded up. Never negative: a date in the past is 0.
// Lives here, outside any component, so components stay pure.
export const daysUntil = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));