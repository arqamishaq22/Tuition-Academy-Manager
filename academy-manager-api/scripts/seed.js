import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "../.env") });

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = parseInt(process.env.DB_PORT || "3306", 10);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "academy_manager";

async function runSeed() {
  const seedPath = path.join(__dirname, "../database/seed.sql");
  console.log(`Reading seed script from ${seedPath}...`);
  let sql = fs
    .readFileSync(seedPath, "utf-8")
    .replace(/^\s*USE\s+`?academy_manager`?\s*;\s*$/gim, "");

  console.log(`Target database: ${DB_NAME} on ${DB_HOST}:${DB_PORT}`);

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    multipleStatements: true,
  });

  try {
    console.log("Applying seed data to MySQL database...");
    // Split on DELIMITER blocks
    if (sql.includes("DELIMITER //")) {
      const parts = sql.split(/DELIMITER \/\/|DELIMITER ;/g);
      const part1 = parts[0];
      const procedure = parts[1].trim().replace(/\/\/\s*$/, "");
      const part2 = parts[2];

      await conn.query(part1);
      await conn.query("DROP PROCEDURE IF EXISTS seed_attendance;");
      await conn.query(procedure);
      await conn.query(part2);
    } else {
      await conn.query(sql);
    }
    console.log("✓ Seed applied successfully!");
  } finally {
    await conn.end();
  }
}

runSeed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
