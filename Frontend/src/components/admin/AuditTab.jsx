import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { timeAgo } from "../../lib/dates.js";
import { errorInfo } from "../../lib/errors.js";
import { ErrorBox, Spinner } from "../ui.jsx";

export default function AuditTab() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin", "audit", page],
    queryFn: async () => (await api.get("/admin/audit", { params: { page, limit: 25 } })).data.data,
  });

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
          <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Admin</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Target</th><th className="px-4 py-3">Reason</th></tr>
        </thead>
        <tbody className="divide-y">
          {data.items.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No admin actions yet.</td></tr>}
          {data.items.map((a) => (
            <tr key={a.id}>
              <td className="whitespace-nowrap px-4 py-3">{timeAgo(a.createdAt)}</td>
              <td className="px-4 py-3">{a.admin}</td>
              <td className="px-4 py-3 font-medium">{a.action}</td>
              <td className="px-4 py-3">{a.target ?? "—"}</td>
              <td className="px-4 py-3 text-slate-600">{a.reason ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-600">
        <span>{data.total} entries</span>
        <div className="flex items-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button>
          <span>Page {data.page} of {Math.max(data.totalPages, 1)}</span>
          <button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}