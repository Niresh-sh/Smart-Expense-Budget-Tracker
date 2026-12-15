import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { fromPaisa, toPaisa } from "../lib/money.js";
import { Alert, Button, Field, Select } from "./ui.jsx";

// initial = an existing budget status item (edit), or null (create)
export default function BudgetForm({ initial, categories, budgetedIds, onClose }) {
  const qc = useQueryClient();
  const isEdit = Boolean(initial);
  const [error, setError] = useState(null);
  const [category, setCategory] = useState(initial?.category.id ?? "");
  const [amount, setAmount] = useState(initial ? fromPaisa(initial.budgetPaisa) : "");

  // Expense categories that don't have a budget yet
  const options = categories.filter((c) => c.type === "expense" && !budgetedIds.has(c.id));

  const save = useMutation({
    mutationFn: (amountPaisa) =>
      isEdit
        ? api.patch(`/budgets/${initial.budgetId}`, { amountPaisa })
        : api.post("/budgets", { category, amountPaisa }),
    onSuccess: () => {
      for (const key of ["budgets", "dashboard"]) qc.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (err) => setError(errorInfo(err)),
  });

  function submit(e) {
    e.preventDefault();
    setError(null);
    const amountPaisa = toPaisa(amount);
    const fields = {};
    if (!amountPaisa) fields.amount = "Enter an amount like 10000";
    if (!isEdit && !category) fields.category = "Choose a category";
    if (Object.keys(fields).length) return setError({ message: "Please fix the errors below", fields });
    save.mutate(amountPaisa);
  }

  const f = error?.fields ?? {};
  return (
    <form onSubmit={submit}>
      {error && <Alert>{error.message}</Alert>}
      {isEdit ? (
        <p className="mb-4 text-sm font-medium">{initial.category.name}</p>
      ) : options.length === 0 ? (
        <Alert>Every expense category already has a budget.</Alert>
      ) : (
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} error={f.category}>
          <option value="">Select…</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}
      <Field label="Monthly limit (Rs)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={f.amount ?? f.amountPaisa} placeholder="10000" required />
      <Button busy={save.isPending} type="submit" disabled={!isEdit && options.length === 0}>
        {isEdit ? "Save changes" : "Set budget"}
      </Button>
    </form>
  );
}