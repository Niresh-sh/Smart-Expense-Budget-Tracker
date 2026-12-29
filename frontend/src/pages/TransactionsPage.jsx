import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useCategories, useTransactions } from "../hooks/queries.js";
import { useDebounced } from "../hooks/useDebounced.js";
import { addDays, displayDate, nptStart } from "../lib/dates.js";
import { errorInfo } from "../lib/errors.js";
import { formatRs } from "../lib/money.js";
import { ErrorBox, Select, Spinner } from "../components/ui.jsx";
import Modal from "../components/Modal.jsx";
import TransactionForm from "../components/TransactionForm.jsx";
import QuickAdd from "../components/QuickAdd.jsx";

const EMPTY = { type: "", category: "", from: "", to: "", search: "" };
const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500";

export default function TransactionsPage() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, transaction = edit
  const search = useDebounced(filters.search);

  const setFilter = (key, value) => {
    setFilters((f) => ({
      ...f,
      [key]: value,
      ...(key === "type" ? { category: "" } : {}),
    }));
    setPage(1); // a filter change must go back to the first page
  };

  const { data: categories = [] } = useCategories();
  const { data, isLoading, isError, error, isFetching } = useTransactions({
    page,
    limit: 20,
    type: filters.type,
    category: filters.category,
    search,
    from: filters.from && nptStart(filters.from),
    to: filters.to && nptStart(addDays(filters.to, 1)), // "to" is exclusive on the server, so +1 day makes it inclusive
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/transactions/${id}`),
    onSuccess: () => {
      for (const key of ["transactions", "dashboard", "budgets", "forecast"])
        qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (err) => alert(errorInfo(err).message),
  });

  const categoryOptions = categories.filter(
    (c) => !filters.type || c.type === filters.type,
  );

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Transactions</h1>
        <button
          onClick={() => setEditing({})}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          + Add
        </button>
      </div>

       <QuickAdd categories={categories} />

       <div className="mb-4 grid gap-3 rounded-xl bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <input
          className={inputClass}
          placeholder="Search description…"
          value={filters.search}
          onChange={(e) => setFilter("search", e.target.value)}
        />
        <Select
          value={filters.type}
          onChange={(e) => setFilter("type", e.target.value)}
          style={{ marginBottom: 0 }}
        >
          <option value="">All types</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
        </Select>
        <Select
          value={filters.category}
          onChange={(e) => setFilter("category", e.target.value)}
        >
          <option value="">All categories</option>
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <input
          type="date"
          className={inputClass}
          value={filters.from}
          onChange={(e) => setFilter("from", e.target.value)}
          aria-label="From date"
        />
        <input
          type="date"
          className={inputClass}
          value={filters.to}
          onChange={(e) => setFilter("to", e.target.value)}
          aria-label="To date"
        />
      </div>

      {isLoading ? (
        <Spinner />
      ) : isError ? (
        <ErrorBox message={errorInfo(error).message} />
      ) : (
        <div
          className={`overflow-x-auto rounded-xl bg-white shadow-sm ${isFetching ? "opacity-70" : ""}`}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.data.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No transactions found.
                  </td>
                </tr>
              )}
              {data.data.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap px-4 py-3">
                    {displayDate(t.date)}
                  </td>
                  <td className="px-4 py-3">
                    {t.description}
                    {t.source !== "manual" && (
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                        {t.source}
                      </span>
                    )}
                    {t.anomaly && (
                      <span
                        className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700"
                        title={`About ${t.anomaly.ratio}x your usual ${formatRs(t.anomaly.medianPaisa)} in this category`}
                      >
                        Unusual
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: t.category?.color }}
                    />
                    {t.category?.name}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${t.type === "income" ? "text-green-600" : "text-red-600"}`}
                  >
                    {t.type === "income" ? "+" : "−"}
                    {formatRs(t.amountPaisa)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      onClick={() => setEditing(t)}
                      className="mr-3 text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() =>
                        window.confirm("Delete this transaction?") &&
                        remove.mutate(t.id)
                      }
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-600">
            <span>{data.total} total</span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {data.page} of {Math.max(data.totalPages, 1)}
              </span>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage(page + 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <Modal
          title={editing.id ? "Edit transaction" : "Add transaction"}
          onClose={() => setEditing(null)}
        >
          <TransactionForm
            initial={editing.id ? editing : null}
            categories={categories}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}
