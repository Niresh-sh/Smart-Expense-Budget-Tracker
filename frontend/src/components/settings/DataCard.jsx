import { useState } from "react";
import { api } from "../../api/client.js";
import { toDateInput } from "../../lib/dates.js";
import { Card } from "../ui.jsx";

export default function DataCard() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      // The token travels in a header, so a plain link would not work: fetch the file, then save it
      const res = await api.get("/users/me/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `smart-tracker-export-${toDateInput()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(err.response?.status === 429 ? "You've downloaded a lot recently. Please try again later." : "Could not prepare your export. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Your data">
      <p className="text-sm text-slate-600">
        Download everything we store about you as one file: profile, transactions, budgets, categories, recurring rules, insights and payment history.
      </p>
      <button onClick={download} disabled={busy} className="mt-3 rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
        {busy ? "Preparing…" : "Download my data"}
      </button>
      {message && <p className="mt-2 text-sm text-red-600">{message}</p>}
    </Card>
  );
}