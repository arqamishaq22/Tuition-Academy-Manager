import { z } from "zod";

export const sendChatMessageSchema = z.object({
  body: z
    .object({
      message: z
        .string({ required_error: "Message is required." })
        .trim()
        .min(1, "Message cannot be empty.")
        .max(1000, "Message must not exceed 1000 characters."),
      conversationId: z.coerce
        .number()
        .int("Conversation ID must be a positive integer.")
        .positive("Conversation ID must be a positive integer.")
        .optional(),
    })
    .strict(),
});

export const listConversationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),
});

export default {
  sendChatMessageSchema,
  listConversationsSchema,
};
