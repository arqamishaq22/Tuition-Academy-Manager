import { api } from "@/lib/api";

export const reportService = {
  getFeeCollection: (params = {}) => api.get("/reports/fee-collection", { params }),
  getAttendance: (params = {}) => api.get("/reports/attendance", { params }),
  getAcademic: (params = {}) => api.get("/reports/academic", { params }),
  exportFeeCollection: (params = {}) =>
    api.download("/reports/fee-collection/export", "fee-collection-report.csv", { params }),
  exportAttendance: (params = {}) =>
    api.download("/reports/attendance/export", "attendance-report.csv", { params }),
  exportAcademic: (params = {}) =>
    api.download("/reports/academic/export", "academic-performance-report.csv", { params }),
};

export default reportService;

