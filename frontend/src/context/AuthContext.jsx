import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sahulat_user")) || null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(
    () => window.location.pathname !== "/auth/google/callback"
  );

  useEffect(() => {
    if (window.location.pathname === "/auth/google/callback") {
      return;
    }

    async function restore() {
      try {
        const { data } = await api.get("/auth/me");
        setUser(data.user);
        localStorage.setItem("sahulat_user", JSON.stringify(data.user));
      } catch {
        setUser(null);
        localStorage.removeItem("sahulat_user");
        localStorage.removeItem("sahulat_token");
      } finally {
        setLoading(false);
      }
    }
    restore();
  }, []);

  useEffect(() => {
    const clear = () => setUser(null);
    window.addEventListener("sahulat:unauthorized", clear);
    return () => window.removeEventListener("sahulat:unauthorized", clear);
  }, []);

  async function login(email, password, admin = false) {
    const { data } = await api.post(`/auth/${admin ? "admin/login" : "login"}`, { email, password });
    localStorage.setItem("sahulat_token", data.token);
    localStorage.setItem("sahulat_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function register(payload) {
    const { data } = await api.post("/auth/register", payload);
    localStorage.setItem("sahulat_token", data.token);
    localStorage.setItem("sahulat_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function completeGoogleLogin(token) {
    localStorage.setItem("sahulat_token", token);
    try {
      const { data } = await api.get("/auth/me");
      localStorage.setItem("sahulat_user", JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    } catch (error) {
      localStorage.removeItem("sahulat_token");
      localStorage.removeItem("sahulat_user");
      setUser(null);
      throw error;
    }
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } finally {
      localStorage.removeItem("sahulat_token");
      localStorage.removeItem("sahulat_user");
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, completeGoogleLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
