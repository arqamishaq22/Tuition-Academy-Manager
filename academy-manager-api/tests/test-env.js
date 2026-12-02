import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Load test defaults first, then fall back to .env for DB credentials,
// without overriding variables already provided in process.env.
dotenv.config({ path: path.join(rootDir, ".env.test") });
dotenv.config({ path: path.join(rootDir, ".env") });

// Always enforce test environment and dedicated test database
process.env.NODE_ENV = "test";
process.env.DB_NAME = "academy_manager_test";

// Provide test-only JWT secrets (>= 32 chars) if not supplied by environment or .env.test
if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
  process.env.JWT_ACCESS_SECRET = "test_only_jwt_access_secret_key_at_least_32_chars_long";
}
if (!process.env.JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET.length < 32) {
  process.env.JWT_REFRESH_SECRET = "test_only_jwt_refresh_secret_key_at_least_32_chars_long";
}

