import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";
import NotificationBell from "./NotificationBell.jsx";

const links = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/transactions", label: "Transactions" },
  { to: "/budgets", label: "Budgets" },
  { to: "/recurring", label: "Recurring" },
  { to: "/categories", label: "Categories" },
  { to: "/settings", label: "Settings" },
  { to: "/plan", label: "Plan" },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const linkClass = ({ isActive }) =>
    `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
      isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"
    }`;

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="border-b bg-white p-4 md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-lg font-bold text-slate-900">Smart Tracker</span>
          <NotificationBell />
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={linkClass}>{l.label}</NavLink>
          ))}
          {user.role === "admin" && <NavLink to="/admin" className={linkClass}>Admin</NavLink>}
        </nav>
        <div className="mt-4 border-t pt-4 text-xs text-slate-500 md:mt-8">
          <div className="truncate font-medium text-slate-700">{user.name}</div>
          <div className="truncate">{user.email}</div>
          <button onClick={logout} className="mt-2 text-blue-600 hover:underline">Log out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}