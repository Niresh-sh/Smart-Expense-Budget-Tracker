import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { Alert, Button, Field, Select } from "./ui.jsx";

export default function CategoryForm({ initial, onClose }) {
  const qc = useQueryClient();
  const isEdit = Boolean(initial?.id);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    type: initial?.type ?? "expense",
    color: initial?.color ?? "#64748b",
  });

  const save = useMutation({
    mutationFn: () =>
      isEdit
        ? api.patch(`/categories/${initial.id}`, { name: form.name, color: form.color }) // type can't change
        : api.post("/categories", form),
    onSuccess: () => {
      for (const key of ["categories", "transactions", "dashboard", "budgets", "recurring"]) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
    onError: (err) => setError(errorInfo(err)),
  });

  const f = error?.fields ?? {};
  return (
    <form onSubmit={(e) => { e.preventDefault(); setError(null); save.mutate(); }}>
      {error && <Alert>{error.message}</Alert>}
      <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={f.name} maxLength={50} required />
      <Select label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} disabled={isEdit}>
        <option value="expense">Expense</option>
        <option value="income">Income</option>
      </Select>
      <label className="mb-4 block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Color</span>
        <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-10 w-16 cursor-pointer rounded border" />
      </label>
      <Button busy={save.isPending} type="submit">{isEdit ? "Save changes" : "Add category"}</Button>
    </form>
  );
}