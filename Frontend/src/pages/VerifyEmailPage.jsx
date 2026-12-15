import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { errorInfo } from "../lib/errors.js";
import { AuthLayout, Alert } from "../components/ui.jsx";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState({ status: token ? "working" : "error", message: token ? "" : "Missing token." });
  const started = useRef(false); // a token works once, and StrictMode runs effects twice

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api
      .post("/auth/verify-email", { token })
      .then((res) => setState({ status: "ok", message: res.data.message }))
      .catch((err) => setState({ status: "error", message: errorInfo(err).message }));
  }, [token]);

  return (
    <AuthLayout title="Email verification">
      {state.status === "working" && <p className="text-sm text-slate-500">Verifying…</p>}
      {state.status === "ok" && <Alert kind="success">{state.message}</Alert>}
      {state.status === "error" && <Alert>{state.message} Request a new link from the login page.</Alert>}
      <Link to="/login" className="text-sm text-blue-600 hover:underline">Go to login</Link>
    </AuthLayout>
  );
}