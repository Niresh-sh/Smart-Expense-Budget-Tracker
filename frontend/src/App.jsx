import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import {AdminRoute, GuestRoute, ProtectedRoute } from "./components/RouteGuards.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import AppLayout from "./components/AppLayout.jsx";
import TransactionsPage from "./pages/TransactionsPage.jsx";
import CategoriesPage from "./pages/CategoriesPage.jsx";
import BudgetsPage from "./pages/BudgetsPage.jsx";
import RecurringPage from "./pages/RecurringPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
const PlanPage = lazy(() => import("./pages/PlanPage.jsx"));
const BillingReturnPage = lazy(() => import("./pages/BillingReturnPage.jsx"));
const AdminPage = lazy(() => import("./pages/AdminPage.jsx"));

          

export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Reachable whether or not you're logged in, because they open from email links */}
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
           <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/budgets" element={<BudgetsPage />} />
          <Route path="/recurring" element={<RecurringPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/billing/return" element={<BillingReturnPage />} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}