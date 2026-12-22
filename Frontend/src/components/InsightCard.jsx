import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useInsight } from "../hooks/queries.js";
import { errorInfo } from "../lib/errors.js";
import { monthLabel, timeAgo } from "../lib/dates.js";
import { Card } from "./ui.jsx";

export default function InsightCard({ month }) {
  const qc = useQueryClient();
  const { data: insight, isLoading } = useInsight(month);

  const generate = useMutation({
    mutationFn: async () => (await api.post("/ai/insights/generate", { month })).data.data,
    onSuccess: (data) => qc.setQueryData(["insight", month], data),
  });

  if (isLoading) return null;

  const button = (label) => (
    <button
      onClick={() => generate.mutate()}
      disabled={generate.isPending}
      className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
    >
      {generate.isPending ? "Writing…" : label}
    </button>
  );

  return (
    <Card title="Monthly insight" className="mt-4">
      {insight ? (
        <>
          <p className="text-sm leading-relaxed text-slate-700">{insight.narrative}</p>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              {insight.source === "ai" ? "Written by AI from your numbers" : "Automatic summary"} · {timeAgo(insight.generatedAt)}
              {insight.partial && " · month still in progress"}
            </span>
            {insight.partial && button("Refresh")}
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-slate-500">Get a short summary of {monthLabel(month)}.</p>
          {button("Generate")}
        </div>
      )}
      {generate.isError && <p className="mt-2 text-xs text-red-600">{errorInfo(generate.error).message}</p>}
    </Card>
  );
}