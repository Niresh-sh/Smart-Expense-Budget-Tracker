import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { AuthLayout, Field, Button, Alert } from "../components/ui.jsx";

export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError({ message: "Please fix the errors below", fields: { confirmPassword: "Passwords must match" } });
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/auth/register", form);
      setDone(data.message);
    } catch (err) {
      setError(errorInfo(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthLayout title="Check your inbox">
        <Alert kind="success">{done}</Alert>
        <Link to="/login" className="text-sm text-blue-600 hover:underline">Back to login</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Track spending, set budgets, get insights">
      {error && <Alert>{error.message}</Alert>}
      <form onSubmit={onSubmit}>
        <Field label="Name" value={form.name} onChange={set("name")} error={error?.fields.name} required />
        <Field label="Email" type="email" value={form.email} onChange={set("email")} error={error?.fields.email} required />
        <Field label="Password" type="password" value={form.password} onChange={set("password")} error={error?.fields.password} required />
        <p className="-mt-2 mb-4 text-xs text-slate-500">At least 8 characters, with a number, an uppercase letter and a special character.</p>
        <Field label="Confirm password" type="password" value={form.confirmPassword} onChange={set("confirmPassword")} error={error?.fields.confirmPassword} required />
        <Button busy={busy} type="submit">Create account</Button>
      </form>
      <p className="mt-4 text-sm">
        Already registered? <Link to="/login" className="text-blue-600 hover:underline">Log in</Link>
      </p>
    </AuthLayout>
  );
}