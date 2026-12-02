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

export default {
  createGlobalRateLimiter,
  globalRateLimiter,
  authRateLimiter,
  bulkAndExportRateLimiter,
};

