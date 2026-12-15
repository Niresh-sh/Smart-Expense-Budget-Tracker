import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useBudgetStatus, useCategories } from "../hooks/queries.js";
import { addMonths, currentMonth, monthLabel } from "../lib/dates.js";
import { errorInfo } from "../lib/errors.js";
import { formatRs } from "../lib/money.js";
import { Card, ErrorBox, Spinner } from "../components/ui.jsx";
import Modal from "../components/Modal.jsx";
import BudgetForm from "../components/BudgetForm.jsx";

const barColor = { ok: "bg-green-500", warning: "bg-amber-500", exceeded: "bg-red-500" };
const textColor = { ok: "text-slate-600", warning: "text-amber-600", exceeded: "text-red-600" };

export default function BudgetsPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [editing, setEditing] = useState(null); // null = closed, {} = new, item = edit
  const { data, isLoading, isError, error } = useBudgetStatus(month);
  const { data: categories = [] } = useCategories();

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/budgets/${id}`),
    onSuccess: () => {
      for (const key of ["budgets", "dashboard"]) qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (err) => alert(errorInfo(err).message),
  });

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  const budgetedIds = new Set(data.items.map((i) => i.category.id));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Budgets</h1>
        <button onClick={() => setEditing({})} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          + Add
        </button>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <button onClick={() => setMonth(addMonths(month, -1))} className="rounded-lg border bg-white px-3 py-1 text-sm">‹</button>
        <span className="w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
        <button
          onClick={() => setMonth(addMonths(month, 1))}
          disabled={month >= currentMonth()}
          className="rounded-lg border bg-white px-3 py-1 text-sm disabled:opacity-40"
        >›</button>
      </div>

      {data.items.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-slate-500">
            No budgets yet. Set a monthly limit on a category like Food & Dining to get alerts at 80% and 100%.
          </p>
        </Card>
      ) : (
        <>
          <Card className="mb-4">
            <div className="text-xs font-medium uppercase text-slate-500">All budgets combined</div>
            <div className="mt-1 text-lg font-bold">
              {formatRs(data.totals.spentPaisa)} <span className="text-sm font-normal text-slate-500">of {formatRs(data.totals.budgetPaisa)}</span>
            </div>
          </Card>

          <div className="space-y-3">
            {data.items.map((b) => (
              <Card key={b.budgetId}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-3 w-3 rounded-full" style={{ background: b.category.color }} />
                    {b.category.name}
                  </span>
                  <span className="text-sm">
                    <button onClick={() => setEditing(b)} className="mr-3 text-blue-600 hover:underline">Edit</button>
                    <button
                      onClick={() => window.confirm(`Delete the ${b.category.name} budget?`) && remove.mutate(b.budgetId)}
                      className="text-red-600 hover:underline"
                    >Delete</button>
                  </span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${barColor[b.level]}`} style={{ width: `${Math.min(b.percentUsed, 100)}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-xs">
                  <span className={textColor[b.level]}>
                    {formatRs(b.spentPaisa)} of {formatRs(b.budgetPaisa)} ({b.percentUsed}%)
                  </span>
                  <span className={textColor[b.level]}>
                    {b.remainingPaisa >= 0 ? `${formatRs(b.remainingPaisa)} left` : `${formatRs(-b.remainingPaisa)} over`}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {editing && (
        <Modal title={editing.budgetId ? "Edit budget" : "Set a budget"} onClose={() => setEditing(null)}>
          <BudgetForm
            initial={editing.budgetId ? editing : null}
            categories={categories}
            budgetedIds={budgetedIds}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}