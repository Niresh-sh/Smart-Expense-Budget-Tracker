import { usePlans, useSubscription } from "../hooks/queries.js";
import { displayDate } from "../lib/dates.js";
import { errorInfo } from "../lib/errors.js";
import { formatRs } from "../lib/money.js";
import { Card, ErrorBox, Spinner } from "../components/ui.jsx";

const LABELS = {
  transactionsPerMonth: "Transactions per month",
  budgets: "Budgets",
  recurringRules: "Recurring rules",
  aiParsesPerDay: "AI quick-add per day",
  insightsPerMonth: "Insights per month",
};

const show = (v) => (v == null ? "Unlimited" : v);

function UsageRow({ label, used, limit }) {
  const full = limit != null && used >= limit;
  return (
    <div className="py-2">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className={full ? "font-semibold text-red-600" : "text-slate-600"}>
          {used}{limit == null ? " (unlimited)" : ` of ${limit}`}
        </span>
      </div>
      {limit != null && (
        <div className="mt-1 h-1.5 rounded-full bg-slate-100">
          <div
            className={`h-1.5 rounded-full ${full ? "bg-red-500" : "bg-blue-500"}`}
            style={{ width: `${Math.min((used * 100) / limit, 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default function PlanPage() {
  const sub = useSubscription();
  const plans = usePlans();

  if (sub.isLoading || plans.isLoading) return <Spinner />;
  if (sub.isError || plans.isError) return <ErrorBox message={errorInfo(sub.error ?? plans.error).message} />;

  const s = sub.data;
  const [free, pro] = plans.data;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Plan</h1>

      <Card>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-medium uppercase text-slate-500">Current plan</div>
            <div className="text-2xl font-bold">{s.name}</div>
          </div>
          {s.tier === "pro" && <div className="text-sm text-slate-600">Active until {displayDate(s.proUntil)}</div>}
        </div>
        <div className="mt-3 divide-y">
          {Object.entries(LABELS).map(([key, label]) => (
            <UsageRow key={key} label={label} used={s.usage[key]} limit={s.limits[key]} />
          ))}
        </div>
      </Card>

      <Card title="Compare plans">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr><th className="py-2" /><th className="py-2">Free</th><th className="py-2">Pro</th></tr>
          </thead>
          <tbody className="divide-y">
            {Object.entries(LABELS).map(([key, label]) => (
              <tr key={key}>
                <td className="py-2">{label}</td>
                <td className="py-2">{show(free.limits[key])}</td>
                <td className="py-2 font-medium">{show(pro.limits[key])}</td>
              </tr>
            ))}
            <tr>
              <td className="py-2">Price</td>
              <td className="py-2">Free</td>
              <td className="py-2 font-medium">
                {pro.prices.map((p) => `${formatRs(p.pricePaisa)} / ${p.months === 12 ? "year" : "month"}`).join(" · ")}
              </td>
            </tr>
          </tbody>
        </table>
        {s.tier === "free" && (
          <p className="mt-4 text-sm text-slate-500">Upgrading with Khalti arrives in the next update.</p>
        )}
      </Card>
    </div>
  );
}