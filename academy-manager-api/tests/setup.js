import fs from "fs";
import path from "path";
import mysql from "mysql2/promise";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

// Enforce test environment
process.env.NODE_ENV = "test";
process.env.DB_NAME = "academy_manager_test";

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = parseInt(process.env.DB_PORT || "3306", 10);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const TEST_DB = "academy_manager_test";

export async function resetDatabase() {
  // 1. Drop and recreate fresh test database
  const rootConn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
  });

  await rootConn.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\`;`);
  await rootConn.query(
    `CREATE DATABASE \`${TEST_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  );
  await rootConn.end();

  // 2. Connect to fresh test database and execute schema
  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: TEST_DB,
    multipleStatements: true,
  });

  const schemaPath = path.resolve(process.cwd(), "database/migrations/001_init.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  await conn.query("SET FOREIGN_KEY_CHECKS = 0;");
  await conn.query(schemaSql);
  await conn.query("SET FOREIGN_KEY_CHECKS = 1;");
  await conn.end();
}

/**
 * Creates a JWT token for test requests
 */
export function createTestToken(user, secret = "antigravity_jwt_access_secret_key_32_chars_min") {
  const userId = user.id || user.userId || user.sub;
  return jwt.sign(
    {
      sub: userId,
      userId: userId,
      academyId: user.academy_id || user.academyId,
      role: user.role,
      email: user.email,
    },
    process.env.JWT_ACCESS_SECRET || secret,
    { expiresIn: "1h" }
  );
}
