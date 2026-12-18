import { api } from "@/lib/api";

export const studentService = {
  getStudents: (params = {}) => api.get("/students", { params }),
  getStudentById: (id) => api.get(`/students/${id}`),
  getNextRollNo: (classId) =>
    api.get("/students/next-roll-no", { params: classId ? { classId } : undefined }),
  createStudent: (data) => api.post("/students", data),
  updateStudent: (id, data) => api.put(`/students/${id}`, data),
  deleteStudent: (id) => api.delete(`/students/${id}`),
  
  uploadPhoto: (id, file) => {
    const formData = new FormData();
    formData.append("photo", file);
    return api.upload(`/students/${id}/photo`, formData);
  },

  importCsv: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.upload("/students/bulk-import", formData);
  },

  exportCsv: (params = {}) => {
    return api.download("/students/export", "students-roster.csv", { params });
  },
};

export default studentService;

