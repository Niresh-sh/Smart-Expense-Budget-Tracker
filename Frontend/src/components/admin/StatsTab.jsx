import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { errorInfo } from "../../lib/errors.js";
import { formatRs } from "../../lib/money.js";
import { Card, ErrorBox, Spinner } from "../ui.jsx";

function Stat({ label, value, note, tone = "text-slate-900" }) {
  return (
    <Card>
      <div className="text-xs font-medium uppercase text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone}`}>{value}</div>
      {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
    </Card>
  );
}

export default function StatsTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => (await api.get("/admin/stats")).data.data,
  });
  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label="Users" value={data.users.total} note={`${data.users.active} active`} />
      <Stat label="Pro users" value={data.users.pro} note="currently active" tone="text-blue-600" />
      <Stat label="New (30 days)" value={data.users.newLast30Days} />
      <Stat
        label="Needs attention"
        value={data.payments.needAttention}
        note={`${data.payments.pending} payments pending`}
        tone={data.payments.needAttention ? "text-red-600" : "text-slate-900"}
      />
      <Stat label="Revenue (30 days)" value={formatRs(data.revenue.last30DaysPaisa)} note={`${data.revenue.paymentsLast30Days} payments`} tone="text-green-600" />
      <Stat label="Revenue (all time)" value={formatRs(data.revenue.allTimePaisa)} />
    </div>
  );
}