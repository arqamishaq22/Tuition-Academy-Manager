/**
 * Lightweight API Client for Academy Manager
 * - Handles base URL prefixing, JSON serialization, and credentials inclusion for cookies
 * - Stores access token in-memory only (never in localStorage)
 * - Automatic token refresh on 401 TOKEN_EXPIRED with request retry
 * - Formats standard server validation errors
 * - Supports FormData uploads and CSV file downloads
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";
const PUBLIC_AUTH_ENDPOINTS = [
  "/auth/login",
  "/auth/parent-login",
  "/auth/signup",
  "/auth/refresh",
];

let inMemoryToken = null;
let refreshPromise = null;
let onAuthFailureCallback = null;
let onMustChangePasswordCallback = null;

export class ApiError extends Error {
  constructor(message, status, code, fieldErrors = [], raw = null) {
    super(message || "An unexpected error occurred");
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors; // Array of { field, message }
    this.raw = raw;
  }

  getFieldMessage(field) {
    const found = this.fieldErrors.find((e) => e.field === field);
    return found ? found.message : null;
  }
}

export function setAccessToken(token) {
  inMemoryToken = token;
}

export function getAccessToken() {
  return inMemoryToken;
}

export function setOnAuthFailure(callback) {
  onAuthFailureCallback = callback;
}

export function setOnMustChangePassword(callback) {
  onMustChangePasswordCallback = callback;
}

function isPublicAuthEndpoint(endpoint = "") {
  return PUBLIC_AUTH_ENDPOINTS.some((path) => endpoint.includes(path));
}

/**
 * Serializes query parameters into a URLSearchParams string
 */
function buildQueryString(params) {
  if (!params) return "";
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      if (Array.isArray(value)) {
        value.forEach((v) => query.append(key, v));
      } else {
        query.append(key, String(value));
      }
    }
  }
  const str = query.toString();
  return str ? `?${str}` : "";
}

/**
 * Attempts to refresh the access token using the HTTP-only refresh cookie
 */
async function refreshAccessToken(isBootstrap = false) {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Refresh failed");
      }

      const json = await res.json();
      const newToken = json.data?.accessToken;
      if (!newToken) {
        throw new Error("No access token in refresh response");
      }

      setAccessToken(newToken);
      return newToken;
    } catch (err) {
      setAccessToken(null);
      if (onAuthFailureCallback) {
        onAuthFailureCallback({
          reason: isBootstrap ? "bootstrap_failed" : "session_expired",
          isBootstrap,
          status: 401,
        });
      }
      throw err;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Core request dispatcher
 */
async function request(endpoint, options = {}, isRetry = false) {
  const {
    method = "GET",
    params,
    body,
    headers = {},
    responseType = "json",
    ...customOptions
  } = options;

  const url = `${BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}${buildQueryString(params)}`;

  const requestHeaders = new Headers(headers);

  // Attach access token if present
  if (inMemoryToken && !requestHeaders.has("Authorization")) {
    requestHeaders.set("Authorization", `Bearer ${inMemoryToken}`);
  }

  // Handle body & Content-Type
  let finalBody = body;
  if (body !== undefined && body !== null) {
    if (body instanceof FormData) {
      // Browser automatically sets multipart/form-data with proper boundary
      requestHeaders.delete("Content-Type");
    } else if (typeof body === "object") {
      requestHeaders.set("Content-Type", "application/json");
      finalBody = JSON.stringify(body);
    }
  }

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: finalBody,
      credentials: "include", // essential for refresh cookies
      ...customOptions,
    });

    // Check for 401 on protected endpoints and attempt token refresh or session expiry redirect
    if (response.status === 401 && !isPublicAuthEndpoint(endpoint)) {
      let isTokenExpired = false;
      const clone = response.clone();
      try {
        const errJson = await clone.json();
        if (errJson?.error?.code === "TOKEN_EXPIRED") {
          isTokenExpired = true;
        }
      } catch {
        // Not JSON
      }

      if (!isRetry && isTokenExpired) {
        try {
          const newToken = await refreshAccessToken(false);
          // Retry original request with new token
          const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
          return await request(endpoint, { ...options, headers: retryHeaders }, true);
        } catch {
          // refreshAccessToken already invoked onAuthFailureCallback; throw 401 ApiError below
          throw new ApiError("Your session has expired. Please sign in again.", 401, "SESSION_EXPIRED");
        }
      }

      // Any other 401 (e.g. NO_TOKEN, INVALID_TOKEN, revoked session) -> force login redirect
      setAccessToken(null);
      if (onAuthFailureCallback) {
        onAuthFailureCallback({ reason: "session_expired", isBootstrap: false, status: 401 });
      }
    }

    // Handle CSV or file downloads
    if (responseType === "blob" || responseType === "text") {
      if (!response.ok) {
        let errorMsg = `Download failed with status ${response.status}`;
        let errorCode = null;
        try {
          const errData = await response.json();
          errorMsg = errData.message || errorMsg;
          errorCode = errData?.error?.code || null;
        } catch {}
        if (response.status === 403 && errorCode === "MUST_CHANGE_PASSWORD" && onMustChangePasswordCallback) {
          onMustChangePasswordCallback();
        }
        throw new ApiError(errorMsg, response.status, errorCode);
      }
      return responseType === "blob" ? await response.blob() : await response.text();
    }

    // Parse JSON response
    let responseData = null;
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      responseData = await response.json();
    }

    if (!response.ok) {
      const status = response.status;
      const message = responseData?.message || `Request failed with status ${status}`;
      const code = responseData?.error?.code || null;
      const fieldErrors = responseData?.error?.errors || responseData?.errors || [];
      if (status === 403 && code === "MUST_CHANGE_PASSWORD" && onMustChangePasswordCallback) {
        onMustChangePasswordCallback();
      }
      throw new ApiError(message, status, code, fieldErrors, responseData);
    }

    return responseData;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    // Network errors (e.g. server down / CORS blocked)
    throw new ApiError(
      err.message === "Failed to fetch"
        ? "Unable to connect to server. Please check your internet connection or verify the backend is running."
        : err.message,
      0,
      "NETWORK_ERROR"
    );
  }
}

/**
 * Public API client methods
 */
export const api = {
  get(endpoint, options = {}) {
    return request(endpoint, { ...options, method: "GET" });
  },

  post(endpoint, body, options = {}) {
    return request(endpoint, { ...options, method: "POST", body });
  },

  put(endpoint, body, options = {}) {
    return request(endpoint, { ...options, method: "PUT", body });
  },

  patch(endpoint, body, options = {}) {
    return request(endpoint, { ...options, method: "PATCH", body });
  },

  delete(endpoint, bodyOrOptions = {}, options = {}) {
    let opts = options;
    let body = undefined;
    if (bodyOrOptions && (bodyOrOptions.params || bodyOrOptions.headers || bodyOrOptions.method === undefined)) {
      if (bodyOrOptions.params || bodyOrOptions.headers) {
        opts = bodyOrOptions;
      } else {
        body = bodyOrOptions;
      }
    }
    return request(endpoint, { ...opts, method: "DELETE", body });
  },

  upload(endpoint, formData, options = {}) {
    return request(endpoint, { ...options, method: "POST", body: formData });
  },

  async download(endpoint, defaultFilename = "export.csv", options = {}) {
    const textData = await request(endpoint, { ...options, method: "GET", responseType: "text" });
    if (typeof window !== "undefined") {
      const blob = new Blob([textData], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", defaultFilename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return textData;
  },

  refreshAccessToken,
};

export default api;

