import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

process.env.NODE_ENV = "test";
process.env.DB_NAME = "academy_manager_test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env.test"), override: true });

