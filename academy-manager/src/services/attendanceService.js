import { api } from "@/lib/api";

export const attendanceService = {
  getClassAttendance: (classId, date) =>
    api.get(`/attendance/class/${classId}`, { params: { date } }),

  markAttendance: (payload) =>
    api.post("/attendance/mark", payload), // { classId, date, records: [{ studentId, status, note }] }

  updateRecord: (id, payload) =>
    api.patch(`/attendance/${id}`, payload), // { status, note }

  getHistory: (params = {}) =>
    api.get("/attendance/history", { params }), // { classId, month, year }

  getDayHistory: (params = {}) =>
    api.get("/attendance/history/day", { params }), // { classId, date }

  getMonthlyReport: (params = {}) =>
    api.get("/attendance/report/monthly", { params }), // { classId, month, year }

  getStudentAttendance: (studentId, params = {}) =>
    api.get(`/attendance/student/${studentId}`, { params }), // { month, year }

  getAbsentees: (date) =>
    api.get("/attendance/absentees", { params: { date } }),

  exportMonthly: (classId, month, year) =>
    api.download("/attendance/report/monthly/export", `attendance-class-${classId}-${month}-${year}.csv`, {
      params: { classId, month, year },
    }),
};

export default attendanceService;

