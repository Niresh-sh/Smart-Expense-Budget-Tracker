import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retry network and server errors, never 4xx (a 400 will fail again)
      retry: (count, err) => (err.response?.status ?? 500) >= 500 && count < 2,
    },
  },
});