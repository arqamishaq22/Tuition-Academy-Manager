import { api } from "@/lib/api";

export const examService = {
  getExams: (params = {}) =>
    api.get("/exams", { params }),

  getExamById: (id) =>
    api.get(`/exams/${id}`),

  createExam: (payload) =>
    api.post("/exams", payload),

  updateExam: (id, payload) =>
    api.put(`/exams/${id}`, payload),

  deleteExam: (id, force = false) =>
    api.delete(`/exams/${id}`, { params: { force } }),

  getScoreSheet: (examId, subjectId) =>
    api.get(`/exams/${examId}/marks`, { params: { subjectId } }),

  saveMarks: (examId, payload) =>
    api.post(`/exams/${examId}/marks`, payload), // { subjectId, records: [{ studentId, marksObtained, isAbsent, remarks }] }

  publishExam: (examId) =>
    api.post(`/exams/${examId}/publish`),

  unpublishExam: (examId) =>
    api.post(`/exams/${examId}/unpublish`),

  getResults: (examId) =>
    api.get(`/exams/${examId}/results`),

  updateRemark: (examId, studentId, remark) =>
    api.put(`/exams/${examId}/remarks/${studentId}`, { remark }),

  getReportCard: (examId, studentId) =>
    api.get(`/exams/${examId}/report-card/${studentId}`),

  exportResults: (examId) =>
    api.download(`/exams/${examId}/results/export`, `exam-${examId}-results.csv`),

  getStudentHistory: (studentId) =>
    api.get(`/exams/student/${studentId}/results`),
};

export default examService;

