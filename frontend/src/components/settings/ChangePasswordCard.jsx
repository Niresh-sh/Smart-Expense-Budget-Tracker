import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, setAccessToken } from "../../api/client.js";
import { useAuth } from "../../context/useAuth.js";
import { errorInfo } from "../../lib/errors.js";
import { Alert, Button, Card, Field } from "../ui.jsx";

const EMPTY = { currentPassword: "", password: "", confirmPassword: "" };

export default function ChangePasswordCard() {
  const { clearSession } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const change = useMutation({
    mutationFn: async () => (await api.post("/auth/change-password", form)).data,
    onSuccess: (data) => {
      setAccessToken(data.accessToken); // this device continues with the fresh session
      setForm(EMPTY);
      setDone(true);
    },
    onError: (err) => setError(errorInfo(err)),
  });

  const signOutEverywhere = useMutation({
    mutationFn: () => api.post("/auth/logout-all"),
    onSuccess: clearSession, // the route guard then sends the user to the login page
    onError: (err) => setError(errorInfo(err)),
  });

  const f = error?.fields ?? {};
  return (
    <Card title="Password and sessions">
      {error && <Alert>{error.message}</Alert>}
      {done && <Alert kind="success">Password changed. Your other devices were signed out.</Alert>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          setDone(false);
          change.mutate();
        }}
      >
        <Field label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set("currentPassword")} error={f.currentPassword} required />
        <Field label="New password" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} error={f.password} required />
        <Field label="Confirm new password" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set("confirmPassword")} error={f.confirmPassword} required />
        <Button busy={change.isPending} type="submit">Change password</Button>
      </form>

      <div className="mt-5 border-t pt-4">
        <p className="text-sm text-slate-600">Lost a device or used a shared computer? End every session, including this one.</p>
        <button
          onClick={() => signOutEverywhere.mutate()}
          disabled={signOutEverywhere.isPending}
          className="mt-2 rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
        >
          Sign out of all devices
        </button>
      </div>
    </Card>
  );
}