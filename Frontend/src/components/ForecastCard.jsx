import { useForecast } from "../hooks/queries.js";
import { formatRs } from "../lib/money.js";
import { Card } from "./ui.jsx";

const confidenceText = {
  low: "Early estimate",
  medium: "Fairly reliable",
  high: "Reliable estimate",
};

export default function ForecastCard() {
  const { data, isLoading, isError } = useForecast();
  if (isLoading || isError || !data) return null; // the forecast must never block the dashboard

  const { total, budgets, daysElapsed, daysInMonth } = data;
  const atRisk = budgets.filter((b) => b.willExceed);

  return (
    <Card title="Month-end forecast" className="mt-4">
      {total.projectedPaisa === 0 ? (
        <p className="text-sm text-slate-500">Not enough spending data yet to forecast this month.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            You've spent <strong>{formatRs(total.spentPaisa)}</strong> by day {daysElapsed} of {daysInMonth}. At this
            pace you'll spend about{" "}
            <strong className="text-slate-900">{formatRs(total.projectedPaisa)}</strong> by the end of the month.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {confidenceText[total.confidence]}
            {total.historyAvgPaisa != null && ` · your recent months averaged ${formatRs(total.historyAvgPaisa)}`}
          </p>
        </>
      )}

      {atRisk.length > 0 && (
        <ul className="mt-3 space-y-1 border-t pt-3">
          {atRisk.map((b) => (
            <li key={b.category.id} className="flex justify-between text-sm">
              <span className="font-medium">{b.category.name}</span>
              <span className="font-semibold text-red-600">
                on track for {formatRs(b.projectedPaisa)} vs budget {formatRs(b.budgetPaisa)} ({b.projectedPercent}%)
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}