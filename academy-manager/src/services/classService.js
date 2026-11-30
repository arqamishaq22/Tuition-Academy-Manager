import { api } from "@/lib/api";

export const classService = {
  getClasses: (params = {}) => api.get("/classes", { params }),
  getClassById: (id) => api.get(`/classes/${id}`),
  createClass: (data) => api.post("/classes", data),
  updateClass: (id, data) => api.put(`/classes/${id}`, data),
  deleteClass: (id) => api.delete(`/classes/${id}`),

  getSubjects: () => api.get("/classes/subjects"),
  createSubject: (data) => api.post("/classes/subjects", data),

  getTeachers: (params = {}) => api.get("/teachers", { params }),
  getTeacherById: (id) => api.get(`/teachers/${id}`),
  createTeacher: (data) => api.post("/teachers", data),
  updateTeacher: (id, data) => api.put(`/teachers/${id}`, data),
  deleteTeacher: (id) => api.delete(`/teachers/${id}`),
};

export default classService;
