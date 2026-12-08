import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { getTeacherScope } from "../utils/teacherScope.js";
import {
  chatMinuteRateLimiter,
  chatDailyRateLimiter,
} from "../middleware/rateLimiters.js";
import { idParamSchema } from "../validators/common.validator.js";
import {
  sendChatMessageSchema,
  listConversationsSchema,
} from "../validators/chat.validator.js";
import chatController from "../controllers/chat.controller.js";

const router = Router();

// All chat routes require an authenticated session
router.use(authenticate);

// Resolve teacherScope strictly from req.user on the server (owner/staff = null, parent = null)
router.use(async (req, _res, next) => {
  try {
    if (req.user?.role === "teacher") {
      const userId = req.user.id || req.user.sub;
      req.teacherScope = await getTeacherScope(userId, req.user.academyId);
    } else {
      req.teacherScope = null;
    }
    if (req.user) {
      req.user.teacherScope = req.teacherScope;
    }
    next();
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/chat
router.post(
  "/",
  chatMinuteRateLimiter,
  chatDailyRateLimiter,
  validate(sendChatMessageSchema),
  chatController.sendMessage
);

// GET /api/v1/chat/conversations
router.get(
  "/conversations",
  validate(listConversationsSchema),
  chatController.listConversations
);

// GET /api/v1/chat/conversations/:id
router.get(
  "/conversations/:id",
  validate(idParamSchema),
  chatController.getConversation
);

export default router;
