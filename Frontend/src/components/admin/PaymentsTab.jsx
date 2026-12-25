import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { cleanParams } from "../../hooks/queries.js";
import { displayDate } from "../../lib/dates.js";
import { errorInfo } from "../../lib/errors.js";
import { formatRs } from "../../lib/money.js";
import { ErrorBox, Spinner } from "../ui.jsx";
import Modal from "../Modal.jsx";

const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export default function PaymentsTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("attention");
  const [page, setPage] = useState(1);
  const [resolving, setResolving] = useState(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin", "payments", status, page],
    queryFn: async () => (await api.get("/admin/payments", { params: cleanParams({ status, page, limit: 20 }) })).data.data,
  });

  const done = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const recheck = useMutation({
    mutationFn: (id) => api.post(`/admin/payments/${id}/recheck`),
    onSuccess: (res) => {
      setMessage(`Rechecked. Status is now: ${res.data.data.status}`);
      done();
    },
    onError: (err) => setMessage(errorInfo(err).message),
  });
  const resolve = useMutation({
    mutationFn: ({ id, note: n }) => api.post(`/admin/payments/${id}/resolve`, { note: n }),
    onSuccess: () => {
      setResolving(null);
      setNote("");
      done();
    },
  });

  const resolveErr = resolve.error && errorInfo(resolve.error);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <select className={field} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); setMessage(""); }}>
          <option value="attention">Needs attention</option>
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="canceled">Canceled</option>
          <option value="expired">Expired</option>
          <option value="">All</option>
        </select>
        {message && <span className="text-sm text-slate-600">{message}</span>}
      </div>

      {isLoading ? (
        <Spinner />
      ) : isError ? (
        <ErrorBox message={errorInfo(error).message} />
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Khalti says</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y">
              {data.items.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Nothing here.</td></tr>}
              {data.items.map((p) => {
                const attention = ["review", "refunded"].includes(p.status) && !p.resolvedAt;
                return (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-4 py-3">{displayDate(p.createdAt)}</td>
                    <td className="px-4 py-3">{p.user?.email}</td>
                    <td className="px-4 py-3">{p.planId} · {formatRs(p.amountPaisa)}</td>
                    <td className="px-4 py-3">
                      {p.status}
                      {p.status === "completed" && !p.granted && <span className="ml-1 text-xs text-red-600">(not granted yet)</span>}
                      {p.resolvedAt && <span className="block text-xs text-slate-500">resolved: {p.resolution}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.lookup ? `${p.lookup.status}, ${formatRs(p.lookup.totalAmountPaisa)}${p.lookup.refunded ? ", refunded" : ""}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {["review", "pending"].includes(p.status) && (
                        <button onClick={() => recheck.mutate(p.id)} disabled={recheck.isPending} className="mr-3 text-blue-600 hover:underline">Recheck</button>
                      )}
                      {attention && <button onClick={() => setResolving(p)} className="text-green-700 hover:underline">Resolve</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-600">
            <span>{data.total} payments</span>
            <div className="flex items-center gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button>
              <span>Page {data.page} of {Math.max(data.totalPages, 1)}</span>
              <button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}

      {resolving && (
        <Modal title="Resolve payment" onClose={() => { setResolving(null); resolve.reset(); }}>
          <p className="mb-3 text-sm text-slate-600">
            {resolving.user?.email} · {formatRs(resolving.amountPaisa)} · {resolving.status}. Describe what you checked or did, for example "refund confirmed in Khalti, Pro revoked".
          </p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={300}
            className="w-full rounded-lg border border-slate-300 p-2 text-sm"
          />
          {resolveErr && <p className="mt-2 text-sm text-red-600">{Object.values(resolveErr.fields)[0] ?? resolveErr.message}</p>}
          <button
            onClick={() => resolve.mutate({ id: resolving.id, note })}
            disabled={note.trim().length < 5 || resolve.isPending}
            className="mt-3 w-full rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Mark as resolved
          </button>
        </Modal>
      )}
    </div>
  );
}