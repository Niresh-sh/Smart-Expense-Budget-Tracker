import { Link } from "react-router-dom";

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, error, ...props }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input
        {...props}
        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 ${
          error ? "border-red-400" : "border-slate-300"
        }`}
      />
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Button({ busy, children, ...props }) {
  return (
    <button
      {...props}
      disabled={busy || props.disabled}
      className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
    >
      {busy ? "Please wait…" : children}
    </button>
  );
}

export function Alert({ kind = "error", children }) {
  const styles = kind === "error" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700";
  return <div className={`mb-4 rounded-lg p-3 text-sm ${styles}`}>{children}</div>;
}

export function Select({ label, error, children, ...props }) {
  return (
    <label className="mb-4 block">
      {label && <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>}
      <select
        {...props}
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 ${
          error ? "border-red-400" : "border-slate-300"
        }`}
      >
        {children}
      </select>
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export const Spinner = () => <div className="p-8 text-center text-sm text-slate-500">Loading…</div>;

export const ErrorBox = ({ message }) => (
  <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{message ?? "Something went wrong."}</div>
);

export const Card = ({ title, children, className = "" }) => (
  <section className={`rounded-xl bg-white p-5 shadow-sm ${className}`}>
    {title && <h2 className="mb-3 text-sm font-semibold text-slate-700">{title}</h2>}
    {children}
  </section>
);

// An error box that offers the plans page when the cause is a plan limit
export function ErrorAlert({ error }) {
  if (!error) return null;
  return (
    <Alert>
      {error.message}
      {error.code === "PLAN_LIMIT" && (
        <Link to="/plan" className="ml-2 font-semibold underline">See plans</Link>
      )}
    </Alert>
  );
}