import rateLimit from "express-rate-limit";
import env from "../config/env.js";

/**
 * 1. Global Rate Limiter
 * Applied to all endpoints to protect against abuse while supporting dashboard traffic.
 * Defaults to 1500 requests per 15 minutes per IP (configurable via RATE_LIMIT_GLOBAL_MAX).
 */
export function createGlobalRateLimiter(maxRequests = env.RATE_LIMIT_GLOBAL_MAX || 1500) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests from this IP address. Please try again after 15 minutes.",
      errors: [{ message: `Rate limit exceeded. Maximum ${maxRequests} requests per 15 minutes.` }],
    },
  });
}

export const globalRateLimiter = createGlobalRateLimiter();

/**
 * 2. Strict Authentication Rate Limiter
 * Applied to login, signup, parent-login, forgot-password, reset-password.
 * 10 attempts per 15 minutes to prevent password guessing and credential stuffing.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again after 15 minutes.",
    errors: [{ message: "Rate limit exceeded. Maximum 10 attempts allowed per 15 minutes." }],
  },
});

/**
 * 3. Bulk Operations & Heavy Export Rate Limiter
 * Applied to CSV bulk student imports, report exports, and full result sheets.
 * 30 requests per 15 minutes per IP to safeguard server memory and database load.
 */
export const bulkAndExportRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many bulk operations or export requests. Please try again in a few minutes.",
    errors: [{ message: "Bulk/Export rate limit exceeded. Max 30 requests per 15 minutes." }],
  },
});

/**
 * 4. AI Chatbot Per-User Rate Limiters
 * Applied behind authenticate so req.user.id is always present.
 * Enforces both a per-minute burst limit (default 20/min) and a daily cap (default 200/24h).
 */
export function createChatMinuteRateLimiter(maxPerMin = env.CHAT_RATE_LIMIT_PER_MIN || 20) {
  return rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: maxPerMin,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `chat:min:user:${req.user?.id ?? "anonymous"}`,
    message: {
      success: false,
      message: "You are sending chat messages too quickly. Please wait a minute before trying again.",
      errors: [{ message: `Chat rate limit exceeded. Maximum ${maxPerMin} requests per minute.` }],
    },
  });
}

export function createChatDailyRateLimiter(maxPerDay = env.CHAT_RATE_LIMIT_DAILY || 200) {
  return rateLimit({
    windowMs: 24 * 60 * 60 * 1000, // 24 hours
    max: maxPerDay,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `chat:day:user:${req.user?.id ?? "anonymous"}`,
    message: {
      success: false,
      message: "You have reached your daily AI assistant message limit. Please try again tomorrow.",
      errors: [{ message: `Daily chat limit exceeded. Maximum ${maxPerDay} requests per 24 hours.` }],
    },
  });
}

export const chatMinuteRateLimiter = createChatMinuteRateLimiter();
export const chatDailyRateLimiter = createChatDailyRateLimiter();

export default {
  createGlobalRateLimiter,
  globalRateLimiter,
  authRateLimiter,
  bulkAndExportRateLimiter,
  createChatMinuteRateLimiter,
  createChatDailyRateLimiter,
  chatMinuteRateLimiter,
  chatDailyRateLimiter,
};

