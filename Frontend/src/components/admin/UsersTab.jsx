import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { cleanParams } from "../../hooks/queries.js";
import { useDebounced } from "../../hooks/useDebounced.js";
import { displayDate } from "../../lib/dates.js";
import { errorInfo } from "../../lib/errors.js";
import { ErrorBox, Spinner } from "../ui.jsx";
import UserDetail from "./UserDetail.jsx";

const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500";

export default function UsersTab() {
  const [f, setF] = useState({ search: "", plan: "", status: "" });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const search = useDebounced(f.search);

  const set = (key) => (e) => {
    setF({ ...f, [key]: e.target.value });
    setPage(1);
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin", "users", { search, plan: f.plan, status: f.status, page }],
    queryFn: async () => (await api.get("/admin/users", { params: cleanParams({ search, plan: f.plan, status: f.status, page, limit: 20 }) })).data.data,
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input className={`${field} w-64`} placeholder="Search name or email…" value={f.search} onChange={set("search")} />
        <select className={field} value={f.plan} onChange={set("plan")}>
          <option value="">All plans</option>
          <option value="pro">Pro</option>
          <option value="free">Free</option>
        </select>
        <select className={field} value={f.status} onChange={set("status")}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {isLoading ? (
        <Spinner />
      ) : isError ? (
        <ErrorBox message={errorInfo(error).message} />
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y">
              {data.items.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No users found.</td></tr>}
              {data.items.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">{u.name}{u.role === "admin" && <span className="ml-2 rounded bg-purple-100 px-1.5 py-0.5 text-xs text-purple-700">admin</span>}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3 capitalize">{u.tier}</td>
                  <td className={`px-4 py-3 ${u.status === "disabled" ? "font-semibold text-red-600" : ""}`}>{u.status}</td>
                  <td className="whitespace-nowrap px-4 py-3">{displayDate(u.createdAt)}</td>
                  <td className="px-4 py-3 text-right"><button onClick={() => setOpenId(u.id)} className="text-blue-600 hover:underline">Manage</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-600">
            <span>{data.total} users</span>
            <div className="flex items-center gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button>
              <span>Page {data.page} of {Math.max(data.totalPages, 1)}</span>
              <button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}

      {openId && <UserDetail userId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}