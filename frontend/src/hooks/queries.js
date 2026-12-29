import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../api/client.js";

// Empty filters must be removed, or the backend rejects them as invalid
export const cleanParams = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== "" && v != null));

export const useCategories = () =>
  useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.get("/categories")).data.data,
    staleTime: 5 * 60_000,
  });

export const useDashboard = (month, months = 6) =>
  useQuery({
    queryKey: ["dashboard", month, months],
    queryFn: async () => (await api.get("/dashboard", { params: { month, months } })).data.data,
    placeholderData: keepPreviousData, // keep showing the old month while the next one loads
  });

export const useTransactions = (params) =>
  useQuery({
    queryKey: ["transactions", params],
    queryFn: async () => (await api.get("/transactions", { params: cleanParams(params) })).data,
    placeholderData: keepPreviousData,
  });

  export const useBudgetStatus = (month) =>
  useQuery({
    queryKey: ["budgets", "status", month],
    queryFn: async () => (await api.get("/budgets/status", { params: { month } })).data.data,
    placeholderData: keepPreviousData,
  });

export const useRecurring = () =>
  useQuery({
    queryKey: ["recurring"],
    queryFn: async () => (await api.get("/recurring")).data.data,
  });

  export const useForecast = () =>
  useQuery({
    queryKey: ["forecast"],
    queryFn: async () => (await api.get("/ai/forecast")).data.data,
    staleTime: 60_000,
  });

  // Resolves to null when no insight exists yet for that month
export const useInsight = (month) =>
  useQuery({
    queryKey: ["insight", month],
    queryFn: async () => (await api.get("/ai/insights", { params: { month } })).data.data,
  });

  export const useAiStatus = () =>
  useQuery({
    queryKey: ["ai-status"],
    queryFn: async () => (await api.get("/ai/status")).data.data,
    staleTime: 10 * 60_000,
  });

  export const usePlans = () =>
  useQuery({
    queryKey: ["plans"],
    queryFn: async () => (await api.get("/billing/plans")).data.data,
    staleTime: 10 * 60_000,
  });

export const useSubscription = () =>
  useQuery({
    queryKey: ["subscription"],
    queryFn: async () => (await api.get("/billing/subscription")).data.data,
    staleTime: 0, // usage changes constantly, so fetch fresh on every visit
  });

  export const usePayments = () =>
  useQuery({
    queryKey: ["payments"],
    queryFn: async () => (await api.get("/billing/payments")).data.data,
    staleTime: 0,
  });