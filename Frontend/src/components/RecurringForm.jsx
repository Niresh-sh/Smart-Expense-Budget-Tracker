import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { toPaisa } from "../lib/money.js";
import { toDateInput } from "../lib/dates.js";
import { Alert, Button, Field, Select } from "./ui.jsx";

export default function RecurringForm({ categories, onClose }) {
  const qc = useQueryClient();
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    type: "expense",
    amount: "",
    category: "",
    description: "",
    frequency: "monthly",
    startDate: toDateInput(),
    endDate: "",
  });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const options = categories.filter((c) => c.type === form.type);

  const save = useMutation({
    mutationFn: (payload) => api.post("/recurring", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recurring"] });
      onClose();
    },
    onError: (err) => setError(errorInfo(err)),
  });

  function submit(e) {
    e.preventDefault();
    setError(null);
    const amountPaisa = toPaisa(form.amount);
    const fields = {};
    if (!amountPaisa) fields.amount = "Enter an amount like 15000";
    if (!form.category) fields.category = "Choose a category";
    if (Object.keys(fields).length) return setError({ message: "Please fix the errors below", fields });

    // Dates go as plain "YYYY-MM-DD": the server turns them into Nepal midnight
    save.mutate({
      type: form.type,
      amountPaisa,
      category: form.category,
      description: form.description,
      frequency: form.frequency,
      startDate: form.startDate,
      ...(form.endDate && { endDate: form.endDate }),
    });
  }

  const f = error?.fields ?? {};
  return (
    <form onSubmit={submit}>
      {error && <Alert>{error.message}</Alert>}
      <Select label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, category: "" })}>
        <option value="expense">Expense</option>
        <option value="income">Income</option>
      </Select>
      <Field label="Amount (Rs)" inputMode="decimal" value={form.amount} onChange={set("amount")} error={f.amount ?? f.amountPaisa} required />
      <Select label="Category" value={form.category} onChange={set("category")} error={f.category}>
        <option value="">Select…</option>
        {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Field label="Description" value={form.description} onChange={set("description")} error={f.description} maxLength={120} required />
      <Select label="Repeats" value={form.frequency} onChange={set("frequency")}>
        <option value="monthly">Every month</option>
        <option value="weekly">Every week</option>
      </Select>
      <Field label="Starts on" type="date" min={toDateInput()} value={form.startDate} onChange={set("startDate")} error={f.startDate} required />
      <Field label="Ends on (optional)" type="date" min={form.startDate} value={form.endDate} onChange={set("endDate")} error={f.endDate} />
      <Button busy={save.isPending} type="submit">Create rule</Button>
    </form>
  );
}