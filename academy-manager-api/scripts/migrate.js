import fs from "fs";
import path from "path";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = parseInt(process.env.DB_PORT || "3306", 10);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "academy_manager";

async function runMigrations() {
  console.log("============================================================");
  console.log("🚀 STARTING DATABASE MIGRATIONS RUNNER");
  console.log("============================================================");
  console.log(`Database Target: ${DB_NAME} on ${DB_HOST}:${DB_PORT} (User: ${DB_USER})`);

  // Step 1: Ensure target database exists
  let rootConn;
  try {
    rootConn = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
    });
    await rootConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } catch (err) {
    console.error(`❌ Failed to connect to MySQL server: ${err.message}`);
    process.exit(1);
  } finally {
    if (rootConn) await rootConn.end();
  }

  // Step 2: Connect to the specific database
  let dbConn;
  try {
    dbConn = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      multipleStatements: true,
    });
    console.log("✓ Connected to target database.");

    // Step 3: Ensure schema_migrations table exists
    await dbConn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) PRIMARY KEY,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Step 4: Fetch applied migrations
    const [rows] = await dbConn.query("SELECT version FROM schema_migrations ORDER BY version ASC");
    const appliedVersions = new Set(rows.map((r) => r.version));

    // Step 5: Read migration files
    const migrationsDir = path.resolve(process.cwd(), "database/migrations");
    if (!fs.existsSync(migrationsDir)) {
      console.log(`Directory ${migrationsDir} does not exist. Nothing to migrate.`);
      return;
    }

    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    console.log(`Found ${migrationFiles.length} migration file(s) in database/migrations/`);

    let appliedCount = 0;
    for (const file of migrationFiles) {
      if (appliedVersions.has(file)) {
        console.log(`  [SKIPPED] ${file} (already applied)`);
        continue;
      }

      console.log(`  [APPLYING] ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sqlContent = fs.readFileSync(filePath, "utf8");

      const startTime = Date.now();
      await dbConn.query(sqlContent);
      await dbConn.query("INSERT INTO schema_migrations (version) VALUES (?)", [file]);
      const durationMs = Date.now() - startTime;

      console.log(`  ✓ [APPLIED] ${file} (${durationMs}ms)`);
      appliedCount++;
    }

    if (appliedCount === 0) {
      console.log("✨ All migrations are up to date. No pending migrations.");
    } else {
      console.log(`🎉 Successfully applied ${appliedCount} migration(s).`);
    }
  } catch (err) {
    console.error(`❌ Migration failed: ${err.message}`);
    process.exit(1);
  } finally {
    if (dbConn) await dbConn.end();
  }
}

runMigrations().catch((err) => {
  console.error("Unhandled error during migration:", err);
  process.exit(1);
});

