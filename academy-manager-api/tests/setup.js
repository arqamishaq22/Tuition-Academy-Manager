import "./test-env.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import jwt from "jsonwebtoken";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_DB = "academy_manager_test";

/**
 * Ensures destructive test database operations only target databases ending in "_test".
 * @param {string} dbName
 */
export function assertTestDatabaseName(dbName) {
  if (typeof dbName !== "string" || !dbName.endsWith("_test") || !/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(
      `Refusing to reset database "${dbName}": database name must be a valid identifier ending in "_test".`
    );
  }
}

/**
 * Reads MySQL connection credentials from environment variables without hardcoding secrets.
 */
function getDbConfig() {
  return {
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "3306", 10),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
  };
}

export async function resetDatabase(targetDb = process.env.DB_NAME || TEST_DB) {
  assertTestDatabaseName(targetDb);

  const dbConfig = getDbConfig();

  // 1. Drop and recreate fresh test database
  const rootConn = await mysql.createConnection(dbConfig);
  try {
    await rootConn.query(`DROP DATABASE IF EXISTS \`${targetDb}\`;`);
    await rootConn.query(
      `CREATE DATABASE \`${targetDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } finally {
    await rootConn.end();
  }

  // 2. Connect to fresh test database and execute schema
  const conn = await mysql.createConnection({
    ...dbConfig,
    database: targetDb,
    multipleStatements: true,
  });

  try {
    const migrationsDir = path.resolve(__dirname, "../database/migrations");
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    await conn.query("SET FOREIGN_KEY_CHECKS = 0;");
    for (const file of migrationFiles) {
      const schemaPath = path.join(migrationsDir, file);
      const schemaSql = fs.readFileSync(schemaPath, "utf8");

      if (/\bUSE\s+`?academy_manager`?\b/i.test(schemaSql) || /\bCREATE\s+DATABASE\b/i.test(schemaSql)) {
        throw new Error(
          `Refusing to execute schema SQL from ${schemaPath}: found hardcoded database creation or USE statement.`
        );
      }

      await conn.query(schemaSql);
    }
    await conn.query("SET FOREIGN_KEY_CHECKS = 1;");
  } finally {
    await conn.end();
  }
}

/**
 * Creates a JWT token for test requests
 */
export function createTestToken(user, secret = process.env.JWT_ACCESS_SECRET) {
  const userId = user.id || user.userId || user.sub;
  const payload = {
    sub: userId,
    userId: userId,
    academyId: user.academy_id || user.academyId,
    role: user.role,
    email: user.email,
  };
  if (user.mustChangePassword !== undefined || user.must_change_password !== undefined) {
    payload.mustChangePassword = Boolean(user.mustChangePassword ?? user.must_change_password);
  }
  return jwt.sign(payload, secret, { expiresIn: "1h" });
}
