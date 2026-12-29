import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { usePayments, usePlans, useSubscription } from "../hooks/queries.js";
import { displayDate,daysUntil } from "../lib/dates.js";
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

const STATUS = {
  completed: "Paid",
  pending: "Waiting for payment",
  canceled: "Canceled",
  expired: "Expired",
  failed: "Failed",
  refunded: "Refunded",
  review: "Needs review",
  created: "Starting",
};

const show = (v) => (v == null ? "Unlimited" : v);

function UsageRow({ label, used, limit }) {
  const full = limit != null && used >= limit;
  return (
    <div className="py-2">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span
          className={full ? "font-semibold text-red-600" : "text-slate-600"}
        >
          {used}
          {limit == null ? " (unlimited)" : ` of ${limit}`}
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
  const qc = useQueryClient();
  const sub = useSubscription();
  const plans = usePlans();
  const payments = usePayments();

  const checkout = useMutation({
    mutationFn: async (plan) =>
      (await api.post("/billing/checkout", { plan })).data.data,
    onSuccess: (data) => {
      if (/^https:\/\//.test(data.paymentUrl))
        window.location.assign(data.paymentUrl);
    },
  });
  const recheck = useMutation({
    mutationFn: (pidx) => api.post("/billing/verify", { pidx }),
    onSuccess: () => {
      for (const key of ["subscription", "payments", "notifications"])
        qc.invalidateQueries({ queryKey: [key] });
    },
  });

  if (sub.isLoading || plans.isLoading) return <Spinner />;
  if (sub.isError || plans.isError)
    return <ErrorBox message={errorInfo(sub.error ?? plans.error).message} />;

  const s = sub.data;
  const [free, pro] = plans.data;
  const isPro = s.tier === "pro";
   const daysLeft = isPro ? daysUntil(s.proUntil) : null;
  const actionError = checkout.error ?? recheck.error;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Plan
      </h1>
       {pro.testMode && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Test mode: payments here use Khalti's test wallet, so no real money is charged.
        </div>
      )}

      <Card>
        <div className="flex items-center justify-between">
          <div>
            {isPro && daysLeft <= 3 && (
              <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                Your Pro plan ends in{" "}
                {daysLeft <= 1 ? "less than a day" : `${daysLeft} days`}. Extend
                it below to keep unlimited access.
              </div>
            )}
            <div className="text-xs font-medium uppercase text-slate-500">
              Current plan
            </div>
            <div className="text-2xl font-bold">{s.name}</div>
          </div>
          {isPro && (
            <div className="text-sm text-slate-600">
              Active until {displayDate(s.proUntil)}
            </div>
          )}
        </div>
        <div className="mt-3 divide-y">
          {Object.entries(LABELS).map(([key, label]) => (
            <UsageRow
              key={key}
              label={label}
              used={s.usage[key]}
              limit={s.limits[key]}
            />
          ))}
        </div>
      </Card>

      <Card title={isPro ? "Extend Pro" : "Upgrade to Pro"}>
        <div className="flex flex-wrap gap-3">
          {pro.prices.map((p) => (
            <button
              key={p.id}
              onClick={() => checkout.mutate(p.id)}
              disabled={checkout.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {checkout.isPending && checkout.variables === p.id
                ? "Opening Khalti…"
                : `${formatRs(p.pricePaisa)} / ${p.months === 12 ? "year" : "month"}`}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          You pay on Khalti's secure page. Each payment adds time to your plan;
          nothing renews automatically.
        </p>
        {actionError && (
          <p className="mt-2 text-sm text-red-600">
            {errorInfo(actionError).message}
          </p>
        )}
      </Card>

      <Card title="Compare plans">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="py-2" />
              <th className="py-2">Free</th>
              <th className="py-2">Pro</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {Object.entries(LABELS).map(([key, label]) => (
              <tr key={key}>
                <td className="py-2">{label}</td>
                <td className="py-2">{show(free.limits[key])}</td>
                <td className="py-2 font-medium">{show(pro.limits[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {payments.data?.length > 0 && (
        <Card title="Payment history">
          <ul className="divide-y text-sm">
            {payments.data.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span>
                  {displayDate(p.createdAt)} ·{" "}
                  {p.planId === "yearly" ? "Pro, 1 year" : "Pro, 1 month"} ·{" "}
                  {formatRs(p.amountPaisa)}
                </span>
                <span className="flex items-center gap-3">
                  <span
                    className={
                      p.status === "completed"
                        ? "font-medium text-green-600"
                        : "text-slate-500"
                    }
                  >
                    {STATUS[p.status]}
                  </span>
                  {p.pidx && (
                    <button
                      onClick={() => recheck.mutate(p.pidx)}
                      disabled={recheck.isPending}
                      className="text-blue-600 hover:underline"
                    >
                      Check status
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
