import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { fromPaisa, toPaisa } from "../lib/money.js";
import { nptStart, toDateInput } from "../lib/dates.js";
import { Alert, Button, Field, Select } from "./ui.jsx";

export default function TransactionForm({ initial, categories, onClose, source }) {
  const qc = useQueryClient();
  const isEdit = Boolean(initial?.id);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    type: initial?.type ?? "expense",
    amount: initial ? fromPaisa(initial.amountPaisa) : "",
    category: initial?.category?.id ?? "",
    description: initial?.description ?? "",
    date: initial ? toDateInput(initial.date) : toDateInput(),
  });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const options = categories.filter((c) => c.type === form.type);

  const save = useMutation({
    mutationFn: (payload) =>
      isEdit
        ? api.patch(`/transactions/${initial.id}`, payload)
        : api.post("/transactions", payload),
    onSuccess: () => {
      for (const key of ["transactions", "dashboard", "budgets", "forecast"]) qc.invalidateQueries({ queryKey: [key] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["transactions"] });
      }, 1500);
      onClose();
    },
    onError: (err) => setError(errorInfo(err)),
  });

  function submit(e) {
    e.preventDefault();
    setError(null);
    const fields = {};
    const amountPaisa = toPaisa(form.amount);
    if (!amountPaisa) fields.amount = "Enter an amount like 450 or 450.50";
    if (!form.category) fields.category = "Choose a category";
    if (Object.keys(fields).length) {
      setError({ message: "Please fix the errors below", fields });
      return;
    }
    save.mutate({
      type: form.type,
      amountPaisa,
      category: form.category,
      description: form.description,
      date: nptStart(form.date),
      ...(source && !isEdit && { source }),
    });
  }

  const f = error?.fields ?? {};
  return (
    <form onSubmit={submit}>
      {error && <Alert>{error.message}</Alert>}
      <Select
        label="Type"
        value={form.type}
        onChange={(e) =>
          setForm({ ...form, type: e.target.value, category: "" })
        }
      >
        <option value="expense">Expense</option>
        <option value="income">Income</option>
      </Select>
      <Field
        label="Amount (Rs)"
        inputMode="decimal"
        value={form.amount}
        onChange={set("amount")}
        error={f.amount ?? f.amountPaisa}
        placeholder="450.00"
        required
      />
      <Select
        label="Category"
        value={form.category}
        onChange={set("category")}
        error={f.category}
      >
        <option value="">Select…</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Field
        label="Description"
        value={form.description}
        onChange={set("description")}
        error={f.description}
        maxLength={120}
        required
      />
      <Field
        label="Date"
        type="date"
        value={form.date}
        onChange={set("date")}
        error={f.date}
        required
      />
      <Button busy={save.isPending} type="submit">
        {isEdit ? "Save changes" : "Add transaction"}
      </Button>
    </form>
  );
}
