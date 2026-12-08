import { api } from "@/lib/api";

export const chatService = {
  sendMessage: ({ message, conversationId } = {}) =>
    api.post(
      "/chat",
      conversationId ? { message, conversationId } : { message }
    ),

  listConversations: (params = {}) =>
    api.get("/chat/conversations", { params }),

  getConversation: (id) =>
    api.get(`/chat/conversations/${id}`),
};

export default chatService;
