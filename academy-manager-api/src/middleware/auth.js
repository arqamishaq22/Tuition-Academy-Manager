import jwt from "jsonwebtoken";
import env from "../config/env.js";
import { query } from "../config/db.js";
import ApiError from "../utils/ApiError.js";

const MUST_CHANGE_PASSWORD_EXEMPT_PATHS = new Set([
  "/api/v1/auth/me",
  "/api/v1/auth/change-password",
  "/api/v1/auth/logout",
  "/api/v1/auth/logout-all",
]);

/**
 * Authentication middleware that verifies the incoming Access Token (JWT).
 * Inspects the HTTP Authorization header (Bearer scheme) and fallback cookie.
 * Attaches decoded user credentials ({ id, sub, academyId, role, mustChangePassword }) to req.user.
 * Blocks routes outside the auth password-change allowlist when must_change_password is true.
 * Returns HTTP 401 with code 'TOKEN_EXPIRED' when the access token has expired.
 */
export async function authenticate(req, res, next) {
  try {
    let token = null;

    // 1. Check Authorization header: Bearer <token>
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }
    // 2. Fallback to HttpOnly cookie
    else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      throw ApiError.unauthorized("Authentication token required. Please log in.");
    }

    // Verify token using secret
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);

    // Normalize user identity: sub is user ID
    req.user = {
      id: decoded.sub,
      sub: decoded.sub,
      academyId: decoded.academyId,
      role: decoded.role,
      mustChangePassword: Boolean(decoded.mustChangePassword),
    };

    if (req.user.mustChangePassword) {
      const requestPath = (req.originalUrl || req.url || "").split("?")[0].replace(/\/+$/, "");
      if (!MUST_CHANGE_PASSWORD_EXEMPT_PATHS.has(requestPath)) {
        const rows = await query(
          "SELECT must_change_password FROM users WHERE id = :userId AND deleted_at IS NULL LIMIT 1",
          { userId: req.user.id }
        );
        if (!rows || rows.length === 0) {
          throw ApiError.unauthorized("User account not found.");
        }
        if (Boolean(rows[0].must_change_password)) {
          throw ApiError.forbidden(
            "You must change your temporary password before accessing other resources.",
            [],
            "MUST_CHANGE_PASSWORD"
          );
        }
        req.user.mustChangePassword = false;
      }
    }

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      next(
        new ApiError(
          401,
          "Access token has expired. Please refresh your session.",
          [{ message: "Token expired", expiredAt: error.expiredAt }],
          "TOKEN_EXPIRED"
        )
      );
    } else if (error.name === "JsonWebTokenError") {
      next(ApiError.unauthorized("Invalid authentication token."));
    } else {
      next(error);
    }
  }
}

export default authenticate;
