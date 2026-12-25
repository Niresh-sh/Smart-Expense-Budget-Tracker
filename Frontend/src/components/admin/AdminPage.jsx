import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client.js";
import StatsTab from "../components/admin/StatsTab.jsx";
import UsersTab from "../components/admin/UsersTab.jsx";
import PaymentsTab from "../components/admin/PaymentsTab.jsx";
import AuditTab from "../components/admin/AuditTab.jsx";

export default function AdminPage() {
  const [tab, setTab] = useState("overview");
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => (await api.get("/admin/stats")).data.data,
  });
  const attention = stats.data?.payments.needAttention ?? 0;

  const tabs = [
    ["overview", "Overview"],
    ["users", "Users"],
    ["payments", "Payments"],
    ["audit", "Audit log"],
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-4 text-2xl font-bold">Admin</h1>
      <div className="mb-5 flex gap-1 border-b">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
            {id === "payments" && attention > 0 && (
              <span className="ml-2 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{attention}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && <StatsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "payments" && <PaymentsTab />}
      {tab === "audit" && <AuditTab />}
    </div>
  );
}