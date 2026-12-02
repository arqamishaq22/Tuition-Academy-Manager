"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { api, setAccessToken, setOnAuthFailure } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [academy, setAcademy] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Handle bootstrap check (refresh token on initial page load)
  const bootstrapAuth = useCallback(async () => {
    try {
      const newToken = await api.refreshAccessToken();
      if (newToken) {
        const res = await api.get("/auth/me");
        if (res.data) {
          setUser(res.data.user);
          setAcademy(res.data.academy);
        }
      }
    } catch {
      // Session expired or no valid refresh cookie
      setUser(null);
      setAcademy(null);
      setAccessToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Listen for auth failure events from the api client
    setOnAuthFailure(() => {
      setUser(null);
      setAcademy(null);
      setAccessToken(null);
      if (
        !pathname.startsWith("/login") &&
        !pathname.startsWith("/signup") &&
        !pathname.startsWith("/change-password")
      ) {
        router.push("/login");
      }
    });

    bootstrapAuth();
  }, [bootstrapAuth, pathname, router]);

  // Standard Owner / Staff / Teacher login
  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    if (res.data) {
      setAccessToken(res.data.accessToken || res.data.tokens?.accessToken);
      setUser(res.data.user);
      setAcademy(res.data.academy);
      return res.data;
    }
    return res;
  };

  // Parent login via Pakistani phone number and password
  const parentLogin = async (phone, password) => {
    const res = await api.post("/auth/parent-login", { phone, password });
    if (res.data) {
      setAccessToken(res.data.accessToken || res.data.tokens?.accessToken);
      setUser(res.data.user);
      setAcademy(res.data.academy);
      return res.data;
    }
    return res;
  };

  // Academy registration
  const signup = async (payload) => {
    const res = await api.post("/auth/signup", payload);
    if (res.data) {
      setAccessToken(res.data.accessToken || res.data.tokens?.accessToken);
      setUser(res.data.user);
      setAcademy(res.data.academy);
      return res.data;
    }
    return res;
  };

  // Sign out and revoke sessions
  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (err) {
      console.warn("Logout request error:", err);
    } finally {
      setAccessToken(null);
      setUser(null);
      setAcademy(null);
      router.push("/login");
    }
  };

  // Update in-memory user/academy details (e.g. after profile edit)
  const updateUserData = (updatedUser, updatedAcademy) => {
    if (updatedUser) setUser((prev) => ({ ...prev, ...updatedUser }));
    if (updatedAcademy) setAcademy((prev) => ({ ...prev, ...updatedAcademy }));
  };

  // Change password (used by forced first-login password change flow)
  const changePassword = async (currentPassword, newPassword) => {
    const res = await api.post("/auth/change-password", { currentPassword, newPassword });
    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
    return res.data || res;
  };

  const value = {
    user,
    academy,
    loading,
    isAuthenticated: !!user,
    mustChangePassword: Boolean(user?.mustChangePassword),
    login,
    parentLogin,
    signup,
    logout,
    changePassword,
    updateUserData,
    refetchUser: bootstrapAuth,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export default AuthContext;

