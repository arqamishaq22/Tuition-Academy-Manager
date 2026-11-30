import { api } from "@/lib/api";

export const dashboardService = {
  getOverview: () => api.get("/dashboard/overview"),
  getFeesTrend: (months = 6) => api.get("/dashboard/fees-trend", { params: { months } }),
  getFeeStatus: (month, year) => api.get("/dashboard/fee-status", { params: { month, year } }),
  getWeeklyAttendance: () => api.get("/dashboard/attendance-weekly"),
  getFeesDue: (days = 7) => api.get("/dashboard/fees-due", { params: { days } }),
  getRecentActivity: (limit = 10) => api.get("/dashboard/recent-activity", { params: { limit } }),
  getTopClasses: () => api.get("/dashboard/top-classes"),
  getLoginActivity: (params = {}) => api.get("/dashboard/login-activity", { params }),
};

export default dashboardService;

