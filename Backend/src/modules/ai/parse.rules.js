import { AppError } from "../../utils/AppError.js";
import { addDaysToDateString, weekdayOf } from "../../utils/month.js";

const MAX_PAISA = 10_000_000_000;

const EXPENSE_KEYWORDS = {
  "Food & Dining": ["lunch", "dinner", "breakfast", "food", "snack", "snacks", "coffee", "tea", "restaurant", "cafe", "momo", "pizza", "burger", "groceries", "grocery", "khaja", "meal"],
  Transport: ["taxi", "uber", "pathao", "bus", "fuel", "petrol", "diesel", "ride", "cab", "parking", "bike", "metro", "flight"],
  "Rent & Housing": ["rent", "mortgage", "housing", "landlord"],
  Utilities: ["electricity", "water", "internet", "wifi", "recharge", "ntc", "ncell", "gas", "utility", "utilities"],
  Shopping: ["shopping", "clothes", "shoes", "shirt", "jacket", "mall", "daraz", "amazon"],
  Health: ["medicine", "doctor", "hospital", "pharmacy", "clinic", "dental", "gym", "checkup"],
  Education: ["tuition", "school", "college", "course", "books", "book", "exam", "fees", "class"],
  Entertainment: ["movie", "cinema", "concert", "party", "game", "games"],
  Subscriptions: ["netflix", "spotify", "subscription", "youtube", "prime", "icloud"],
};

const INCOME_KEYWORDS = {
  Salary: ["salary", "paycheck", "payroll", "wage", "wages"],
  Freelance: ["freelance", "client", "gig"],
  Business: ["business", "sales"],
  Gift: ["gift"],
};

const INCOME_HINTS = ["salary", "received", "earned", "income", "bonus", "refund", "freelance", "paycheck", "credited", "paid me", "got paid", "payment from"];

const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const MULTIPLIER = { k: 1_000, thousand: 1_000, lakh: 100_000, lac: 100_000 };

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (text, word) => new RegExp(`(^|[^a-z0-9])${escapeRe(word)}([^a-z0-9]|$)`, "i").test(text);

export function isRealDate(s) {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const tooOldOrFuture = (s, today) => s > today || s < addDaysToDateString(today, -366);

// Finds a date in the text. Returns the date, the text without it, and a flag if it was unusable.
export function extractDate(text, today) {
  const strip = (m) => text.replace(m[0], " ");
  let m;

  if ((m = text.match(/\b\d{4}-\d{2}-\d{2}\b/))) {
    const ok = isRealDate(m[0]) && !tooOldOrFuture(m[0], today);
    return { date: ok ? m[0] : today, rest: strip(m), invalid: !ok };
  }
  if ((m = text.match(/\bday before yesterday\b/i))) return { date: addDaysToDateString(today, -2), rest: strip(m) };
  if ((m = text.match(/\byesterday\b/i))) return { date: addDaysToDateString(today, -1), rest: strip(m) };
  if ((m = text.match(/\b(\d{1,3})\s+days?\s+ago\b/i))) {
    const n = Number(m[1]);
    return n <= 365 ? { date: addDaysToDateString(today, -n), rest: strip(m) } : { date: today, rest: strip(m), invalid: true };
  }
  if ((m = text.match(/\b(?:last\s+|on\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i))) {
    // The most recent past occurrence of that weekday (a full week ago if it is that day today)
    const diff = (weekdayOf(today) - WEEKDAYS[m[1].toLowerCase()] + 7) % 7 || 7;
    return { date: addDaysToDateString(today, -diff), rest: strip(m) };
  }
  if ((m = text.match(/\b(today|tonight|this morning|this evening)\b/i))) return { date: today, rest: strip(m) };
  return { date: today, rest: text };
}

// Finds an amount in the text and converts it to integer paisa
export function extractAmount(text) {
  const patterns = [
    /(?:\b(?:rs|npr|inr)\.?|रु\.?)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac)?(?![a-z0-9])/i,
    /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac)?\s*(?:rs|npr|inr|rupees?|रु)(?![a-z])/i,
    /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac)?(?![a-z0-9])/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, ""));
    const paisa = Math.round(n * (MULTIPLIER[m[2]?.toLowerCase()] ?? 1) * 100);
    if (Number.isFinite(paisa) && paisa > 0 && paisa <= MAX_PAISA) {
      return { amountPaisa: paisa, rest: text.replace(m[0], " ") };
    }
  }
  return { amountPaisa: null, rest: text };
}

export const detectType = (text) => (INCOME_HINTS.some((w) => hasWord(text, w)) ? "income" : "expense");

export function fallbackCategory(pool, type) {
  const name = type === "income" ? "Other Income" : "Other";
  return pool.find((c) => c.user == null && c.name === name) ?? pool[0] ?? null;
}

export function pickCategory(text, categories, type) {
  const pool = categories.filter((c) => c.type === type);

  // 1. A custom category whose name appears in the sentence
  const custom = pool.find((c) => c.user != null && hasWord(text, c.name));
  if (custom) return { category: custom, matched: true };

  // 2. Keywords mapped to the default categories
  const table = type === "income" ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const [name, words] of Object.entries(table)) {
    if (words.some((w) => hasWord(text, w))) {
      const cat = pool.find((c) => c.user == null && c.name === name);
      if (cat) return { category: cat, matched: true };
    }
  }
  return { category: fallbackCategory(pool, type), matched: false };
}

const FILLER = /\b(spent|spend|paid|pay|bought|buy|got|received|earned|for|on|at|the|a|an|my|i|was|of|to|rs|npr|inr|rupees?)\b/gi;

function buildDescription(rest, fallback) {
  let d = rest.replace(FILLER, " ").replace(/[^\p{L}\p{N}\s&'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!d) d = fallback;
  return d.charAt(0).toUpperCase() + d.slice(1);
}

// How many amounts does the text contain? ("lunch 500 and dinner 300" -> 2)
// Call this on text with the date already removed, so "3 days ago" isn't counted.
export function countAmounts(text) {
  return (text.match(/(?<![\d.,])\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|lakh|lac))?(?!\w)/gi) ?? []).length;
}

export function parseWithRules(text, categories, today) {
  const warnings = [];
  const d = extractDate(text, today);
  if (d.invalid) warnings.push("I couldn't use that date, so I used today.");

  const a = extractAmount(d.rest);
  if (!a.amountPaisa) {
    throw new AppError('I couldn\'t find an amount. Try something like "spent 450 on lunch yesterday".', 422, "PARSE_FAILED");
  }

  const type = detectType(text);
  const { category, matched } = pickCategory(text, categories, type);
  if (!category) throw new AppError("No category is available for that transaction", 422, "PARSE_FAILED");
  if (!matched) warnings.push("I couldn't tell the category. Please check it.");

  return {
    type,
    amountPaisa: a.amountPaisa,
    category: { id: category._id.toString(), name: category.name },
    description: buildDescription(a.rest, category.name),
    date: d.date,
    parsedBy: "rules",
    warnings,
  };
}