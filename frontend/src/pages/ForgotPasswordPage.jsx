import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { AuthLayout, Field, Button, Alert } from "../components/ui.jsx";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setDone(data.message);
    } catch (err) {
      setError(errorInfo(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Forgot your password?" subtitle="We'll email you a reset link">
      {error && <Alert>{error.message}</Alert>}
      {done ? (
        <Alert kind="success">{done}</Alert>
      ) : (
        <form onSubmit={onSubmit}>
          <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error?.fields.email} required />
          <Button busy={busy} type="submit">Send reset link</Button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-block text-sm text-blue-600 hover:underline">Back to login</Link>
    </AuthLayout>
  );
}