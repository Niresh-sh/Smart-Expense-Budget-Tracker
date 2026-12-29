import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useCategories } from "../hooks/queries.js";
import { errorInfo } from "../lib/errors.js";
import { Card, ErrorBox, Spinner } from "../components/ui.jsx";
import Modal from "../components/Modal.jsx";
import CategoryForm from "../components/CategoryForm.jsx";

export default function CategoriesPage() {
  const qc = useQueryClient();
  const { data: categories = [], isLoading, isError, error } = useCategories();
  const [editing, setEditing] = useState(null); // null = closed, {} = new, category = edit

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/categories/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
    // The server explains why (used by transactions, a budget, or a recurring rule)
    onError: (err) => alert(errorInfo(err).message),
  });

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox message={errorInfo(error).message} />;

  const group = (type) => categories.filter((c) => c.type === type);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Categories</h1>
        <button onClick={() => setEditing({})} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          + Add
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[["expense", "Expense categories"], ["income", "Income categories"]].map(([type, title]) => (
          <Card key={type} title={title}>
            <ul className="divide-y">
              {group(type).map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                    {c.name}
                    {c.isSystem && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">Default</span>}
                  </span>
                  {!c.isSystem && (
                    <span>
                      <button onClick={() => setEditing(c)} className="mr-3 text-blue-600 hover:underline">Edit</button>
                      <button
                        onClick={() => window.confirm(`Delete "${c.name}"?`) && remove.mutate(c.id)}
                        className="text-red-600 hover:underline"
                      >Delete</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {editing && (
        <Modal title={editing.id ? "Edit category" : "Add category"} onClose={() => setEditing(null)}>
          <CategoryForm initial={editing.id ? editing : null} onClose={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}