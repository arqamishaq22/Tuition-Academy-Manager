import { api } from "@/lib/api";

export const noticeService = {
  getNotices: (params = {}) => api.get("/notices", { params }),
  getNoticeById: (id) => api.get(`/notices/${id}`),
  createNotice: (data) => api.post("/notices", data),
  updateNotice: (id, data) => api.put(`/notices/${id}`, data),
  deleteNotice: (id) => api.delete(`/notices/${id}`),
  togglePin: (id, data) => api.patch(`/notices/${id}/pin`, data),
};

export default noticeService;

