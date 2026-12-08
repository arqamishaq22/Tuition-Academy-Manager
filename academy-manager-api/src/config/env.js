import dotenv from "dotenv";
import { z } from "zod";
import path from "path";
import { fileURLToPath } from "url";

// Load environment variables from .env file
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envFile = process.env.NODE_ENV === "test" ? ".env.test" : ".env";
dotenv.config({ path: path.resolve(__dirname, `../../${envFile}`) });

/**
 * Zod Schema to validate all required and optional environment variables at startup.
 * If any critical variable is missing or improperly typed, the process will fail early
 * with a clear descriptive message for easy debugging.
 */
const envSchema = z.object({
  PORT: z
    .string()
    .default("5000")
    .transform((val) => parseInt(val, 10)),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  DB_HOST: z.string().default("localhost"),
  DB_PORT: z
    .string()
    .default("3306")
    .transform((val) => parseInt(val, 10)),
  DB_USER: z.string().default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().default("academy_manager"),
  JWT_ACCESS_SECRET: z
    .string({ required_error: "JWT_ACCESS_SECRET is required" })
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters long"),
  JWT_REFRESH_SECRET: z
    .string({ required_error: "JWT_REFRESH_SECRET is required" })
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters long"),
  JWT_ACCESS_EXPIRES: z.string().default("15m"),
  JWT_REFRESH_EXPIRES: z.string().default("7d"),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((val) => val === "true"),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),
  ENABLE_SWAGGER: z
    .string()
    .default("false")
    .transform((val) => val === "true"),
  RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().default(1500),

  // Google Gemini AI Chatbot Configuration (server still boots if GEMINI_API_KEY is unset)
  GEMINI_API_KEY: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z.string().trim().min(1).optional()
  ),
  GEMINI_MODEL: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z.string().trim().min(1).default("gemini-3.5-flash-lite")
  ),
  CHAT_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(20),
  CHAT_RATE_LIMIT_DAILY: z.coerce.number().int().positive().default(200),
  CHAT_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1024),
  CHAT_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
});

// Parse and validate current process.env
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables detected at startup:");
  parsed.error.errors.forEach((err) => {
    console.error(`  - ${err.path.join(".")}: ${err.message}`);
  });
  process.exit(1);
}

export const env = parsed.data;
export default env;
