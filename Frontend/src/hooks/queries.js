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