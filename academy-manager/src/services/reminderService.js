import { api } from "@/lib/api";

export const reminderService = {
  previewFees: (payload) => api.post("/reminders/fees/preview", payload),
  sendFees: (payload) => api.post("/reminders/fees/send", payload),
  previewAbsent: (payload) => api.post("/reminders/absent", payload),
  getReceiptReminder: (paymentId) => api.post(`/reminders/receipt/${paymentId}`),
  getResultReminder: (examId, studentId) => api.post(`/reminders/result/${examId}/${studentId}`),
  getLogs: (params = {}) => api.get("/reminders/logs", { params }),
  getQueue: () => api.get("/reminders/queue"),
  sendQueue: (payload = {}) => api.post("/reminders/queue/send", payload),
};

export default reminderService;

