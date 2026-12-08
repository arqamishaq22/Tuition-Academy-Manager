import asyncHandler from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";
import { getPagination } from "../utils/pagination.js";
import chatService from "../services/chat.service.js";

/**
 * POST /api/v1/chat
 * Sends a prompt to the role-scoped AI academy assistant.
 */
export const sendMessage = asyncHandler(async (req, res) => {
  const aiClient = req.app?.get("geminiClient") || null;
  const result = await chatService.sendChatMessage(
    req.user,
    {
      message: req.body.message,
      conversationId: req.body.conversationId,
    },
    { aiClient }
  );

  return sendSuccess(res, result);
});

/**
 * GET /api/v1/chat/conversations
 * Lists conversations owned by the authenticated user.
 */
export const listConversations = asyncHandler(async (req, res) => {
  const { limit, offset, formatMeta } = getPagination(req, 20);
  const { conversations, total } = await chatService.listConversations(req.user, {
    limit,
    offset,
  });
  return sendSuccess(res, conversations, formatMeta(total));
});

/**
 * GET /api/v1/chat/conversations/:id
 * Returns one conversation and its message history for its owner only.
 */
export const getConversation = asyncHandler(async (req, res) => {
  const conversation = await chatService.getConversationById(req.user, req.params.id);
  return sendSuccess(res, conversation);
});

export default {
  sendMessage,
  listConversations,
  getConversation,
};
