import { api } from "@/lib/api";

export const parentService = {
  getChildren: () => api.get("/parent/children"),
  getChildSummary: (studentId) => api.get(`/parent/children/${studentId}/summary`),
  getChildAttendance: (studentId, month, year) =>
    api.get(`/parent/children/${studentId}/attendance`, { params: { month, year } }),
  getChildFees: (studentId) => api.get(`/parent/children/${studentId}/fees`),
  getChildFeeReceipt: (studentId, feeId) =>
    api.get(`/parent/children/${studentId}/fees/${feeId}/receipt`),
  getChildResults: (studentId) => api.get(`/parent/children/${studentId}/results`),
  getChildReportCard: (studentId, examId) =>
    api.get(`/parent/children/${studentId}/results/${examId}/report-card`),
  getNotices: () => api.get("/parent/notices"),
  markNoticeRead: (noticeId) => api.post(`/parent/notices/${noticeId}/read`),
  getAcademyContact: () => api.get("/parent/academy-contact"),
};

export default parentService;

