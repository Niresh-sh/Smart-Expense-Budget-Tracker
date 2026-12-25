import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { displayDate, timeAgo } from "../../lib/dates.js";
import { errorInfo } from "../../lib/errors.js";
import { formatRs } from "../../lib/money.js";
import { Spinner } from "../ui.jsx";
import Modal from "../Modal.jsx";

const btn = "rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50";

export default function UserDetail({ userId, onClose }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("30");

  const detail = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: async () => (await api.get(`/admin/users/${userId}`)).data.data,
  });

  const act = useMutation({
    mutationFn: ({ method, url, body }) => api[method](url, { ...body, reason }),
    onSuccess: () => {
      setReason("");
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
  });
  const run = (method, url, body) => act.mutate({ method, url, body });

  const err = act.error && errorInfo(act.error);
  const reasonOk = reason.trim().length >= 5;

  if (detail.isLoading) return <Modal title="User" onClose={onClose} wide><Spinner /></Modal>;
  if (detail.isError) return <Modal title="User" onClose={onClose} wide><p className="text-sm text-red-600">{errorInfo(detail.error).message}</p></Modal>;

  const { user, subscription: s, payments, history } = detail.data;
  const isAdmin = user.role === "admin";

  return (
    <Modal title={user.name} onClose={onClose} wide>
      <div className="grid gap-1 text-sm sm:grid-cols-2">
        <div><span className="text-slate-500">Email: </span>{user.email}{!user.emailVerified && " (not verified)"}</div>
        <div><span className="text-slate-500">Role: </span>{user.role}</div>
        <div><span className="text-slate-500">Status: </span><span className={user.status === "disabled" ? "font-semibold text-red-600" : ""}>{user.status}</span></div>
        <div><span className="text-slate-500">Joined: </span>{displayDate(user.createdAt)}</div>
        <div className="sm:col-span-2">
          <span className="text-slate-500">Plan: </span>{s.name}{user.proUntil && ` until ${displayDate(user.proUntil)}`}
        </div>
      </div>

      <h3 className="mt-4 text-sm font-semibold">Usage</h3>
      <div className="mt-1 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
        <div>Transactions this month: {s.usage.transactionsPerMonth}</div>
        <div>Budgets: {s.usage.budgets}</div>
        <div>Recurring rules: {s.usage.recurringRules}</div>
        <div>AI quick-add today: {s.usage.aiParsesPerDay}</div>
        <div>Insights this month: {s.usage.insightsPerMonth}</div>
      </div>

      <h3 className="mt-4 text-sm font-semibold">Payments</h3>
      {payments.length === 0 ? (
        <p className="text-xs text-slate-500">None.</p>
      ) : (
        <ul className="mt-1 divide-y text-xs">
          {payments.map((p) => (
            <li key={p.id} className="flex justify-between py-1">
              <span>{displayDate(p.createdAt)} · {p.planId} · {formatRs(p.amountPaisa)}</span>
              <span>{p.status}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-sm font-semibold">Recent admin actions</h3>
      {history.length === 0 ? (
        <p className="text-xs text-slate-500">None.</p>
      ) : (
        <ul className="mt-1 divide-y text-xs">
          {history.map((h) => (
            <li key={h.id} className="py-1">
              <span className="font-medium">{h.action}</span> by {h.admin} · {timeAgo(h.createdAt)}
              {h.reason && <span className="block text-slate-500">“{h.reason}”</span>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 rounded-lg bg-slate-50 p-4">
        <h3 className="text-sm font-semibold">Actions</h3>
        <label className="mt-2 block text-xs text-slate-600">
          Reason (required, saved in the audit log)
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={days}
            onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
            aria-label="Days to grant"
          />
          <button
            className={`${btn} bg-blue-600 text-white`}
            disabled={!reasonOk || !Number(days) || act.isPending}
            onClick={() => run("post", `/admin/users/${user.id}/plan`, { action: "grant", days: Number(days) })}
          >
            Grant Pro days
          </button>
          <button
            className={`${btn} border bg-white`}
            disabled={!reasonOk || act.isPending}
            onClick={() => run("post", `/admin/users/${user.id}/plan`, { action: "revoke" })}
          >
            Revoke Pro
          </button>
          {!isAdmin && (
            <button
              className={`${btn} ${user.status === "active" ? "bg-red-600 text-white" : "bg-green-600 text-white"}`}
              disabled={!reasonOk || act.isPending}
              onClick={() => run("patch", `/admin/users/${user.id}/status`, { status: user.status === "active" ? "disabled" : "active" })}
            >
              {user.status === "active" ? "Disable account" : "Enable account"}
            </button>
          )}
        </div>
        {err && <p className="mt-2 text-sm text-red-600">{Object.values(err.fields)[0] ?? err.message}</p>}
      </div>
    </Modal>
  );
}