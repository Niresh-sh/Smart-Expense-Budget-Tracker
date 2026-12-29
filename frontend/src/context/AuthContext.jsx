import { useEffect, useState } from "react";
import { api, refreshSession, setAccessToken, setSessionLostHandler } from "../api/client.js";
import { queryClient } from "../lib/queryClient.js";
import { AuthContext } from "./authContextObject.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until we know if a session exists

  useEffect(() => {
    setSessionLostHandler(() => {
      setUser(null);
      queryClient.clear();
    });
    // On startup: try to restore the session from the refresh cookie
    refreshSession()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    queryClient.clear(); // start every login with an empty cache
    setAccessToken(data.accessToken);
    setUser(data.user);
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } finally {
      setAccessToken(null);
      setUser(null);
      queryClient.clear();
    }
  }

  async function reloadUser() {
    const { data } = await api.get("/auth/me");
    setUser(data.user);
  }

  // Used after the account was deleted or all sessions ended: there is no server call to make
  function clearSession() {
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, reloadUser, clearSession }}>
      {children}
    </AuthContext.Provider>
  );
}