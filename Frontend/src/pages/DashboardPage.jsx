import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDashboard } from "../hooks/queries.js";
import { addMonths, currentMonth, displayDate, monthLabel, shortMonth } from "../lib/dates.js";
import { formatRs } from "../lib/money.js";
import { errorInfo } from "../lib/errors.js";
import { Card, ErrorBox, Spinner } from "../components/ui.jsx";
import ForecastCard from "../components/ForecastCard.jsx";
import InsightCard from "../components/InsightCard.jsx";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact" });

function Stat({ label, value, tone = "text-slate-900", note,month }) {
  return (
    <Card>
      <div className="text-xs font-medium uppercase text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone}`}>{value}</div>
      {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
       {/* ...after the grid with the three <Stat /> cards: */}
      
    </Card>
  );
}

function changeNote(pct) {
  if (pct == null) return "No spending last month to compare";
  if (pct === 0) return "Same as last month";
  return `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"} than last month`;
}

export default function DashboardPage() {
  const [month, setMonth] = useState(currentMonth());
  const { data, isLoading, isError, error } = useDashboard(month);

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  const { summary, categoryBreakdown, monthlyTrend, recentTransactions, budgetAlerts } = data;
  const pieData = categoryBreakdown.map((c) => ({ name: c.category.name, value: c.totalPaisa, color: c.category.color }));
  const trendData = monthlyTrend.map((m) => ({ label: shortMonth(m.month), Income: m.incomePaisa, Expenses: m.expensePaisa }));
  const money = (v) => formatRs(v);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setMonth(addMonths(month, -1))} className="rounded-lg border bg-white px-3 py-1 text-sm">‹</button>
          <span className="w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
          <button
            onClick={() => setMonth(addMonths(month, 1))}
            disabled={month >= currentMonth()}
            className="rounded-lg border bg-white px-3 py-1 text-sm disabled:opacity-40"
          >›</button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Income" value={formatRs(summary.incomePaisa)} tone="text-green-600" />
        <Stat
          label="Expenses"
          value={formatRs(summary.expensePaisa)}
          tone="text-red-600"
          note={changeNote(summary.expenseChangePercent)}
        />
        <Stat
          label="Balance"
          value={formatRs(summary.balancePaisa)}
          tone={summary.balancePaisa < 0 ? "text-red-600" : "text-slate-900"}
          note={`${summary.transactionCount} transactions`}
        />
      </div>

      {month === currentMonth() && <ForecastCard />}
      <InsightCard month={month} />

      {budgetAlerts.length > 0 && (
        <Card title="Budget alerts" className="mt-4">
          <ul className="space-y-2">
            {budgetAlerts.map((b) => (
              <li key={b.budgetId} className="flex items-center justify-between text-sm">
                <span className="font-medium">{b.category.name}</span>
                <span className={b.level === "exceeded" ? "font-semibold text-red-600" : "font-semibold text-amber-600"}>
                  {formatRs(b.spentPaisa)} of {formatRs(b.budgetPaisa)} ({b.percentUsed}%)
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Spending by category">
          {pieData.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No expenses this month.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>
                    {pieData.map((d) => <Cell key={d.name} fill={d.color} />)}
                  </Pie>
                  <Tooltip formatter={money} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Last months">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" />
                <YAxis tickFormatter={(v) => compact.format(v / 100)} width={50} />
                <Tooltip formatter={money} />
                <Legend />
                <Bar dataKey="Income" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Recent transactions" className="mt-4">
        {recentTransactions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Nothing recorded this month yet.</p>
        ) : (
          <ul className="divide-y">
            {recentTransactions.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <div className="font-medium">{t.description}</div>
                  <div className="text-xs text-slate-500">{t.category?.name} · {displayDate(t.date)}</div>
                </div>
                <span className={t.type === "income" ? "font-semibold text-green-600" : "font-semibold text-red-600"}>
                  {t.type === "income" ? "+" : "−"}{formatRs(t.amountPaisa)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}