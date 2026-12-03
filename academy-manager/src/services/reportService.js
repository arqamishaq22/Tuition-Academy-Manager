import { api } from "@/lib/api";

export const reportService = {
  getFeeCollection: (params = {}) =>
    api.get("/reports/fee-collection", { params: { ...params, format: "json" } }),
  exportFeeCollection: (params = {}) =>
    api.download("/reports/fee-collection", "fee-collection-report.csv", {
      params: { ...params, format: "csv" },
    }),

  getOutstanding: (params = {}) =>
    api.get("/reports/outstanding", { params: { ...params, format: "json" } }),
  exportOutstanding: (params = {}) =>
    api.download("/reports/outstanding", "outstanding-fees-report.csv", {
      params: { ...params, format: "csv" },
    }),

  getAttendanceSummary: (params = {}) =>
    api.get("/reports/attendance-summary", { params: { ...params, format: "json" } }),
  exportAttendanceSummary: (params = {}) =>
    api.download("/reports/attendance-summary", "attendance-summary-report.csv", {
      params: { ...params, format: "csv" },
    }),

  getStudentStrength: () =>
    api.get("/reports/student-strength", { params: { format: "json" } }),
  exportStudentStrength: () =>
    api.download("/reports/student-strength", "student-strength-report.csv", {
      params: { format: "csv" },
    }),

  getIncomeVsSalary: (params = {}) =>
    api.get("/reports/income-vs-teacher-salary", { params: { ...params, format: "json" } }),
  exportIncomeVsSalary: (params = {}) =>
    api.download("/reports/income-vs-teacher-salary", "income-vs-salaries-report.csv", {
      params: { ...params, format: "csv" },
    }),

  getClassPerformance: (params = {}) =>
    api.get("/reports/class-performance", { params: { ...params, format: "json" } }),
  exportClassPerformance: (params = {}) =>
    api.download("/reports/class-performance", "class-performance-report.csv", {
      params: { ...params, format: "csv" },
    }),
};

export default reportService;
