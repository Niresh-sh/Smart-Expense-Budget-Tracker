import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { AuthLayout, Field, Button, Alert } from "../components/ui.jsx";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [error, setError] = useState(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { data } = await api.post("/auth/reset-password", { token, ...form });
      setDone(data.message);
    } catch (err) {
      setError(errorInfo(err));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout title="Reset password">
        <Alert>This link is missing its token. Request a new one.</Alert>
        <Link to="/forgot-password" className="text-sm text-blue-600 hover:underline">Forgot password</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      {error && <Alert>{error.message}</Alert>}
      {done ? (
        <>
          <Alert kind="success">{done}</Alert>
          <Link to="/login" className="text-sm text-blue-600 hover:underline">Go to login</Link>
        </>
      ) : (
        <form onSubmit={onSubmit}>
          <Field label="New password" type="password" value={form.password} onChange={set("password")} error={error?.fields.password} required />
          <Field label="Confirm password" type="password" value={form.confirmPassword} onChange={set("confirmPassword")} error={error?.fields.confirmPassword} required />
          <Button busy={busy} type="submit">Update password</Button>
        </form>
      )}
    </AuthLayout>
  );
}