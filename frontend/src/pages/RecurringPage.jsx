import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useCategories, useRecurring } from "../hooks/queries.js";
import { displayDate } from "../lib/dates.js";
import { errorInfo } from "../lib/errors.js";
import { formatRs } from "../lib/money.js";
import { Card, ErrorBox, Spinner } from "../components/ui.jsx";
import Modal from "../components/Modal.jsx";
import RecurringForm from "../components/RecurringForm.jsx";

export default function RecurringPage() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const { data: rules, isLoading, isError, error } = useRecurring();
  const { data: categories = [] } = useCategories();

  const onDone = () => qc.invalidateQueries({ queryKey: ["recurring"] });
  const toggle = useMutation({
    mutationFn: (r) => api.patch(`/recurring/${r.id}`, { active: !r.active }),
    onSuccess: onDone,
    onError: (err) => alert(errorInfo(err).message),
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/recurring/${id}`),
    onSuccess: onDone,
    onError: (err) => alert(errorInfo(err).message),
  });

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Recurring</h1>
        <button onClick={() => setCreating(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          + Add
        </button>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Rules like rent or salary. The system adds each transaction automatically on its date.
        Deleting a rule never removes transactions it already created.
      </p>

      {rules.length === 0 ? (
        <Card><p className="py-8 text-center text-sm text-slate-500">No recurring rules yet.</p></Card>
      ) : (
        <div className="space-y-3">
          {rules.map((r) => (
            <Card key={r.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium">
                    {r.description}
                    {!r.active && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">Paused / ended</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: r.category.color }} />
                    {r.category.name} · {r.frequency === "monthly" ? "every month" : "every week"}
                    {r.endDate && ` · until ${displayDate(r.endDate)}`}
                  </div>
                  {r.active && <div className="mt-1 text-xs text-slate-500">Next: {displayDate(r.nextRunAt)}</div>}
                </div>
                <div className="text-right">
                  <div className={`font-semibold ${r.type === "income" ? "text-green-600" : "text-red-600"}`}>
                    {r.type === "income" ? "+" : "−"}{formatRs(r.amountPaisa)}
                  </div>
                  <div className="mt-2 text-sm">
                    <button onClick={() => toggle.mutate(r)} className="mr-3 text-blue-600 hover:underline">
                      {r.active ? "Pause" : "Resume"}
                    </button>
                    <button
                      onClick={() => window.confirm("Delete this rule?") && remove.mutate(r.id)}
                      className="text-red-600 hover:underline"
                    >Delete</button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {creating && (
        <Modal title="New recurring rule" onClose={() => setCreating(false)}>
          <RecurringForm categories={categories} onClose={() => setCreating(false)} />
        </Modal>
      )}
    </div>
  );
}