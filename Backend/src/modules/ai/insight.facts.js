const rupees = (paisa) => "Rs " + Math.round(paisa / 100).toLocaleString("en-IN");
const pct = (now, before) => (before > 0 ? Math.round(((now - before) * 100) / before) : null);

// Names are user-written, so strip control characters and cap the length
const cleanName = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 40);

export function buildFacts(stats, month, partial) {
  const [y, m] = month.split("-").map(Number);
  const net = stats.income - stats.expense;
  return {
    month: new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    partialMonth: partial,
    income: rupees(stats.income),
    expenses: rupees(stats.expense),
    balance: { kind: net >= 0 ? "saved" : "overspent", amount: rupees(Math.abs(net)) },
    savingsRatePercent: stats.income > 0 ? Math.round((net * 100) / stats.income) : null,
    expenseChangeVsPreviousMonthPercent: pct(stats.expense, stats.prevExpense),
    topCategories: stats.categories.slice(0, 3).map((c) => ({
      name: cleanName(c.name),
      amount: rupees(c.totalPaisa),
      percentOfExpenses: stats.expense ? Math.round((c.totalPaisa * 100) / stats.expense) : 0,
      changeVsPreviousMonthPercent: pct(c.totalPaisa, c.previousPaisa),
    })),
    budgets: stats.budgets.slice(0, 8).map((b) => ({
      category: cleanName(b.category.name),
      used: rupees(b.spentPaisa),
      limit: rupees(b.budgetPaisa),
      percentUsed: b.percentUsed,
      status: b.level, // ok, warning or exceeded
    })),
    unusualExpenses: stats.unusual,
  };
}

// The fallback, and also the answer when no LLM is configured
export function templateNarrative(f) {
  const lines = [`${f.partialMonth ? "So far in" : "In"} ${f.month}, you spent ${f.expenses} and earned ${f.income}.`];

  const change = f.expenseChangeVsPreviousMonthPercent;
  if (change != null) {
    lines.push(
      change === 0
        ? "Spending is the same as the previous month."
        : `Spending is ${Math.abs(change)}% ${change > 0 ? "higher" : "lower"} than the previous month.`,
    );
  }
  const top = f.topCategories[0];
  if (top) lines.push(`Your biggest category was ${top.name} at ${top.amount} (${top.percentOfExpenses}% of expenses).`);

  const over = f.budgets.filter((b) => b.status === "exceeded").map((b) => b.category);
  const near = f.budgets.filter((b) => b.status === "warning").map((b) => b.category);
  if (over.length) lines.push(`You went over budget in ${over.join(", ")}.`);
  if (near.length) lines.push(`You are close to your budget limit in ${near.join(", ")}.`);

  if (f.expenses !== "Rs 0" || f.income !== "Rs 0") {
    lines.push(f.balance.kind === "saved" ? `You kept ${f.balance.amount} after expenses.` : `You spent ${f.balance.amount} more than you earned.`);
  }
  return lines.join(" ");
}

// Every number the model writes must already exist in the facts.
// Small whole numbers (counts like "3 categories") are allowed.
const numbersIn = (text) => String(text).replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [];

export function isGrounded(text, facts) {
  const allowed = new Set(numbersIn(JSON.stringify(facts)));
  return numbersIn(text).every((n) => allowed.has(n) || (Number.isInteger(Number(n)) && Number(n) <= 10));
}