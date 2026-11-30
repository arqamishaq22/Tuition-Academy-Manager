import { api } from "@/lib/api";

export const feeService = {
  generateFees: (payload) =>
    api.post("/fees/generate", payload), // { month, year, classId }

  getFees: (params = {}) =>
    api.get("/fees", { params }), // { month, year, classId, status, q, page, limit, sortBy, order }

  getSummary: (month, year) =>
    api.get("/fees/summary", { params: { month, year } }),

  getStudentFees: (studentId) =>
    api.get(`/fees/student/${studentId}`),

  collectPayment: (payload) =>
    api.post("/fees/payments", payload), // { feeId or studentId, amount, method, transactionId, note }

  getReceipt: (paymentId) =>
    api.get(`/fees/payments/${paymentId}/receipt`),

  getPayments: (params = {}) =>
    api.get("/fees/payments", { params }),

  reversePayment: (paymentId, reason) =>
    api.delete(`/fees/payments/${paymentId}`, { reason }),

  adjustFee: (feeId, payload) =>
    api.patch(`/fees/${feeId}`, payload), // { lateFee, note }

  getDefaulters: (minMonths = 1) =>
    api.get("/fees/defaulters", { params: { minMonths } }),

  exportCsv: (params = {}) =>
    api.download("/fees/export", "fee-report.csv", { params }),

  getStructure: () =>
    api.get("/fees/structure"),

  updateStructure: (payload) =>
    api.put("/fees/structure", payload), // { updates: [{ classId, monthlyFee }], applyToActiveStudents }
};

export default feeService;

