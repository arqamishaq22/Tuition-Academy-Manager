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

