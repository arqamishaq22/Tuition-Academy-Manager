import { api } from "@/lib/api";

export const settingsService = {
  getSettings: () => api.get("/settings"),
  updateProfile: (data) => api.put("/settings/profile", data),
  updateFees: (data) => api.put("/settings/fees", data),
  updateGrading: (data) => api.put("/settings/grading", data),
  updateNotifications: (data) => api.put("/settings/notifications", data),
  
  uploadLogo: (file) => {
    const formData = new FormData();
    formData.append("logo", file);
    return api.upload("/settings/logo", formData);
  },

  getTeam: () => api.get("/settings/team"),
  inviteTeamMember: (data) => api.post("/settings/team/invite", data),
  updateTeamMember: (id, data) => api.patch(`/settings/team/${id}`, data),
  deleteTeamMember: (id) => api.delete(`/settings/team/${id}`),

  getPlan: () => api.get("/settings/plan"),
};

export default settingsService;

