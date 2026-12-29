import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export const api = axios.create({ baseURL, withCredentials: true }); // cookies are sent

let accessToken = null; // memory only
let onSessionLost = () => {};

export const setAccessToken = (token) => {
  accessToken = token;
};
export const setSessionLostHandler = (fn) => {
  onSessionLost = fn;
};

// One refresh at a time. Everyone who asks while it's running gets the same promise.
let refreshPromise = null;
export function refreshSession() {
  if (!refreshPromise) {
    // Plain axios, not `api`, so a failed refresh can't trigger the interceptor again
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh`, null, { withCredentials: true })
      .then((res) => {
        accessToken = res.data.accessToken;
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const isAuthEndpoint = original?.url?.startsWith("/auth/");

    if (error.response?.status === 401 && original && !original._retry && !isAuthEndpoint) {
      original._retry = true; // retry once only, so we can never loop
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch {
        accessToken = null;
        onSessionLost(); // refresh failed: send the user to the login page
      }
    }
    return Promise.reject(error);
  },
);