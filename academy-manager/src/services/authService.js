import { api } from "@/lib/api";

export const authService = {
  login: (credentials) => api.post("/auth/login", credentials),
  parentLogin: (payload) => api.post("/auth/parent-login", payload),
  signup: (payload) => api.post("/auth/signup", payload),
  logout: () => api.post("/auth/logout"),
  logoutAll: () => api.post("/auth/logout-all"),
  getMe: () => api.get("/auth/me"),
  updateMe: (data) => api.patch("/auth/me", data),
  changePassword: (data) => api.post("/auth/change-password", data),
  forgotPassword: (email) => api.post("/auth/forgot-password", { email }),
  resetPassword: (payload) => api.post("/auth/reset-password", payload),
};

export default authService;

