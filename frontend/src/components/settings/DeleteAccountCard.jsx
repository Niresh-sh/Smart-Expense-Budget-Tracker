import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/useAuth.js";
import { errorInfo } from "../../lib/errors.js";
import { Alert, Card, Field } from "../ui.jsx";
import Modal from "../Modal.jsx";

export default function DeleteAccountCard() {
  const { user, clearSession } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(null);

  const remove = useMutation({
    mutationFn: () => api.post("/users/me/delete", { password, confirm }),
    onSuccess: clearSession, // the account is gone: just end the local session
    onError: (err) => setError(errorInfo(err)),
  });

  const close = () => {
    setOpen(false);
    setPassword("");
    setConfirm("");
    setError(null);
  };

  return (
    <Card title="Delete account">
      {user.role === "admin" ? (
        <p className="text-sm text-slate-600">Admin accounts can't be deleted here. Ask another admin to do it.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">Permanently delete your account and everything in it. This cannot be undone.</p>
          <button onClick={() => setOpen(true)} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
            Delete my account…
          </button>
        </>
      )}

      {open && (
        <Modal title="Delete your account?" onClose={close}>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Your transactions, budgets, categories, recurring rules, insights and notifications are erased.</li>
            <li>Any remaining Pro time is lost, and nothing is refunded.</li>
            <li>Payment records are kept for accounting, without any link to you.</li>
            <li>Download your data first if you want a copy.</li>
          </ul>
          {error && <Alert>{error.message}</Alert>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              remove.mutate();
            }}
          >
            <Field label="Your password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Field label='Type DELETE to confirm' value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" required />
            <button
              type="submit"
              disabled={confirm !== "DELETE" || !password || remove.isPending}
              className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {remove.isPending ? "Deleting…" : "Permanently delete my account"}
            </button>
          </form>
        </Modal>
      )}
    </Card>
  );
}