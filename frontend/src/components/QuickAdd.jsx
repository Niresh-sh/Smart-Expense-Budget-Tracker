import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { useAiStatus } from "../hooks/queries.js";
import { errorInfo } from "../lib/errors.js";
import Modal from "./Modal.jsx";
import TransactionForm from "./TransactionForm.jsx";

export default function QuickAdd({ categories }) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState(null);
  const { data: status } = useAiStatus();

  const parse = useMutation({
    mutationFn: async () => (await api.post("/ai/parse-transaction", { text })).data.data,
    onSuccess: setDraft,
  });

  function submit(e) {
    e.preventDefault();
    if (text.trim().length >= 3) parse.mutate();
  }
  function close() {
    setDraft(null);
    setText("");
    parse.reset();
  }

  return (
    <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder='Quick add: "spent 450 on lunch yesterday"'
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={parse.isPending || text.trim().length < 3}
          className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {parse.isPending ? "Reading…" : "Add"}
        </button>
      </form>
      <p className="mt-2 text-xs text-slate-500">
        Nothing is saved until you confirm.
        {status?.llmEnabled && " Your sentence is sent to an AI service to be read."}
      </p>
      {parse.isError && <p className="mt-2 text-sm text-red-600">{errorInfo(parse.error).message}</p>}

      {draft && (
        <Modal title="Confirm transaction" onClose={close}>
          <p className="mb-3 text-xs text-slate-500">
            {draft.parsedBy === "ai" ? "Read by AI" : "Read by simple rules"}. Check everything before saving.
          </p>
          {draft.warnings.length > 0 && (
            <ul className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              {draft.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <TransactionForm
            source="ai"
            categories={categories}
            onClose={close}
            initial={{
              type: draft.type,
              amountPaisa: draft.amountPaisa,
              category: { id: draft.category.id },
              description: draft.description,
              date: draft.date,
            }}
          />
        </Modal>
      )}
    </div>
  );
}