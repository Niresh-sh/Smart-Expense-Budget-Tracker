import { createContext, useEffect, useState } from "react";
import { api, refreshSession, setAccessToken, setSessionLostHandler } from "../api/client.js";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until we know if a session exists

  useEffect(() => {
    setSessionLostHandler(() => setUser(null));
    // On startup: try to restore the session from the refresh cookie
    refreshSession()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }

    async function reloadUser() {
    const { data } = await api.get("/auth/me");
    setUser(data.user);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, reloadUser }}>{children}</AuthContext.Provider>
  );
}

