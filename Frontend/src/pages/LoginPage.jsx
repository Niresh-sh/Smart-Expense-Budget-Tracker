import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { AuthLayout, Field, Button, Alert } from "../components/ui.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNotice("");
    setBusy(true);
    try {
      await login(email, password);
      navigate(location.state?.from ?? "/dashboard", { replace: true });
    } catch (err) {
      setError(errorInfo(err));
      setBusy(false);
    }
  }

  async function resend() {
    try {
      await api.post("/auth/resend-verification", { email });
      setNotice("If that account needs verification, we've sent a new link.");
    } catch (err) {
      setError(errorInfo(err));
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to your expense tracker">
      {error && (
        <Alert>
          {error.message}
          {error.code === "EMAIL_NOT_VERIFIED" && (
            <button type="button" onClick={resend} className="ml-2 font-semibold underline">
              Resend link
            </button>
          )}
        </Alert>
      )}
      {notice && <Alert kind="success">{notice}</Alert>}
      <form onSubmit={onSubmit}>
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error?.fields.email} required />
        <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={error?.fields.password} required />
        <Button busy={busy} type="submit">Log in</Button>
      </form>
      <div className="mt-4 flex justify-between text-sm">
        <Link to="/forgot-password" className="text-blue-600 hover:underline">Forgot password?</Link>
        <Link to="/register" className="text-blue-600 hover:underline">Create account</Link>
      </div>
    </AuthLayout>
  );
}