import fs from "fs";
import path from "path";
import env from "../config/env.js";

const isDev = env.NODE_ENV === "development";
const logsDir = path.resolve(process.cwd(), "logs");
const errorLogFile = path.resolve(logsDir, "error.log");
const MAX_LOG_SIZE = 5 * 1024 * 1024; // 5MB

// Ensure logs directory exists
if (!fs.existsSync(logsDir)) {
  try {
    fs.mkdirSync(logsDir, { recursive: true });
  } catch { }
}

/**
 * Strips sensitive keys like passwords and tokens from objects before logging
 */
function sanitizeArg(arg) {
  if (!arg) return arg;
  if (typeof arg === "string") {
    return arg.replace(/(password|token|secret|refreshToken|accessToken)["':\s=]+([^"',\s&]+)/gi, "$1: [REDACTED]");
  }
  if (typeof arg === "object" && !(arg instanceof Error)) {
    try {
      const cloned = JSON.parse(JSON.stringify(arg));
      const sensitiveKeys = ["password", "passwordHash", "token", "refreshToken", "accessToken", "secret"];
      const redactObj = (obj) => {
        for (const k of Object.keys(obj)) {
          if (sensitiveKeys.some((s) => k.toLowerCase().includes(s.toLowerCase()))) {
            obj[k] = "[REDACTED]";
          } else if (typeof obj[k] === "object" && obj[k] !== null) {
            redactObj(obj[k]);
          }
        }
      };
      redactObj(cloned);
      return cloned;
    } catch {
      return "[Object]";
    }
  }
  return arg;
}

/**
 * Rotates logs/error.log if it exceeds MAX_LOG_SIZE (keeps up to 3 archives)
 */
function rotateLogsIfNeeded() {
  try {
    if (fs.existsSync(errorLogFile)) {
      const stats = fs.statSync(errorLogFile);
      if (stats.size >= MAX_LOG_SIZE) {
        const file3 = path.resolve(logsDir, "error.3.log");
        const file2 = path.resolve(logsDir, "error.2.log");
        const file1 = path.resolve(logsDir, "error.1.log");

        if (fs.existsSync(file2)) fs.renameSync(file2, file3);
        if (fs.existsSync(file1)) fs.renameSync(file1, file2);
        fs.renameSync(errorLogFile, file1);
      }
    }
  } catch { }
}

/**
 * Appends error line to logs/error.log
 */
function writeToFile(level, message, ...args) {
  try {
    rotateLogsIfNeeded();
    const timestamp = new Date().toISOString();
    const sanitizedArgs = args.map(sanitizeArg);
    const detail = sanitizedArgs.length > 0 ? " " + JSON.stringify(sanitizedArgs) : "";
    const logLine = `[${timestamp}] [${level}] ${message}${detail}\n`;
    fs.appendFileSync(errorLogFile, logLine, "utf8");
  } catch { }
}

export const logger = {
  info: (message, ...args) => {
    const timestamp = new Date().toISOString();
    const sanitizedArgs = args.map(sanitizeArg);
    console.log(`[${timestamp}] \x1b[36m[INFO]\x1b[0m ${message}`, ...sanitizedArgs);
  },

  success: (message, ...args) => {
    const timestamp = new Date().toISOString();
    const sanitizedArgs = args.map(sanitizeArg);
    console.log(`[${timestamp}] \x1b[32m[SUCCESS]\x1b[0m ${message}`, ...sanitizedArgs);
  },

  warn: (message, ...args) => {
    const timestamp = new Date().toISOString();
    const sanitizedArgs = args.map(sanitizeArg);
    console.warn(`[${timestamp}] \x1b[33m[WARN]\x1b[0m ${message}`, ...sanitizedArgs);
  },

  error: (message, ...args) => {
    const timestamp = new Date().toISOString();
    const sanitizedArgs = args.map(sanitizeArg);
    console.error(`[${timestamp}] \x1b[31m[ERROR]\x1b[0m ${message}`, ...sanitizedArgs);
    writeToFile("ERROR", message, ...args);
  },

  debug: (message, ...args) => {
    if (isDev) {
      const timestamp = new Date().toISOString();
      const sanitizedArgs = args.map(sanitizeArg);
      console.debug(`[${timestamp}] \x1b[35m[DEBUG]\x1b[0m ${message}`, ...sanitizedArgs);
    }
  },
};

export default logger;
