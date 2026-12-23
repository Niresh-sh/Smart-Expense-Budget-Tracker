import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useAuth } from "../context/useAuth.js";
import { displayDate } from "../lib/dates.js";
import { errorInfo } from "../lib/errors.js";
import { Alert, Card } from "../components/ui.jsx";

const MESSAGES = {
  pending: "Your payment is still being processed. Pro will activate automatically once it is confirmed. You can also check the status on the Plan page.",
  canceled: "The payment was canceled, so you were not charged.",
  expired: "The payment link expired. Please start again from the Plan page.",
  failed: "The payment could not be started. Please try again.",
  refunded: "This payment was refunded.",
  review: "We could not confirm this payment automatically. Please contact support and mention the time of your payment.",
  created: "The payment has not been completed yet.",
};

export default function BillingReturnPage() {
  const [params] = useSearchParams();
  const pidx = params.get("pidx"); // the ONLY value we read. Everything else in this URL can be forged.
  const qc = useQueryClient();
  const { reloadUser } = useAuth();
  const started = useRef(false); // StrictMode runs effects twice in development
  const [state, setState] = useState({ phase: pidx ? "working" : "error", message: pidx ? "" : "Missing payment reference." });

  useEffect(() => {
    if (!pidx || started.current) return;
    started.current = true;
    api
      .post("/billing/verify", { pidx })
      .then((res) => {
        setState({ phase: "done", result: res.data.data });
        for (const key of ["subscription", "payments", "notifications"]) qc.invalidateQueries({ queryKey: [key] });
        return reloadUser();
      })
      .catch((err) => setState((s) => (s.phase === "done" ? s : { phase: "error", message: errorInfo(err).message })));
  }, [pidx, qc, reloadUser]);

  const r = state.result;
  return (
    <div className="mx-auto max-w-md">
      <Card title="Payment">
        {state.phase === "working" && <p className="text-sm text-slate-500">Confirming your payment with Khalti…</p>}
        {state.phase === "error" && <Alert>{state.message}</Alert>}
        {state.phase === "done" && r.status === "completed" && (
          <Alert kind="success">Payment confirmed. Your Pro plan is active until {displayDate(r.proUntil)}.</Alert>
        )}
        {state.phase === "done" && r.status !== "completed" && <Alert>{MESSAGES[r.status] ?? MESSAGES.review}</Alert>}
        <Link to="/plan" className="text-sm text-blue-600 hover:underline">Go to the Plan page</Link>
      </Card>
    </div>
  );
}