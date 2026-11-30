import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import dotenv from "dotenv";

dotenv.config();

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = process.env.DB_PORT || "3306";
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "academy_manager";

async function createBackup() {
  const backupsDir = path.resolve(process.cwd(), "backups");
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

  const backupFilename = `backup_${DB_NAME}_${timestamp}.sql`;
  const backupFilePath = path.join(backupsDir, backupFilename);

  console.log("============================================================");
  console.log("📦 STARTING MYSQL DATABASE BACKUP");
  console.log("============================================================");
  console.log(`Database:  ${DB_NAME} on ${DB_HOST}:${DB_PORT}`);
  console.log(`Target:    ${backupFilePath}`);

  const args = [
    `--host=${DB_HOST}`,
    `--port=${DB_PORT}`,
    `--user=${DB_USER}`,
    "--single-transaction",
    "--quick",
    "--routines",
    "--triggers",
  ];

  if (DB_PASSWORD) {
    args.push(`--password=${DB_PASSWORD}`);
  }

  args.push(DB_NAME);

  const fileStream = fs.createWriteStream(backupFilePath);
  const mysqldump = spawn("mysqldump", args, {
    shell: true,
  });

  mysqldump.stdout.pipe(fileStream);

  let stderrOutput = "";
  mysqldump.stderr.on("data", (data) => {
    stderrOutput += data.toString();
  });

  mysqldump.on("error", (err) => {
    console.error(`❌ Failed to start mysqldump: ${err.message}`);
    console.error("Please verify that 'mysqldump' is installed and present in your system PATH.");
    process.exit(1);
  });

  mysqldump.on("close", (code) => {
    if (code !== 0) {
      console.error(`❌ mysqldump process exited with error code ${code}`);
      if (stderrOutput) {
        console.error("Stderr details:\n", stderrOutput);
      }
      process.exit(code || 1);
    }

    const stats = fs.statSync(backupFilePath);
    const sizeKb = (stats.size / 1024).toFixed(2);
    console.log(`✓ Backup completed successfully! (${sizeKb} KB)`);
    console.log(`✓ File saved at: ${backupFilePath}`);
    console.log("\n------------------------------------------------------------");
    console.log("RESTORATION INSTRUCTIONS:");
    console.log("------------------------------------------------------------");
    console.log("To restore this database backup:");
    console.log(`1. Using MySQL CLI:`);
    console.log(`   mysql -h ${DB_HOST} -P ${DB_PORT} -u ${DB_USER} -p ${DB_NAME} < "${backupFilePath}"`);
    console.log(`2. On PowerShell:`);
    console.log(`   Get-Content "${backupFilePath}" | mysql -h ${DB_HOST} -P ${DB_PORT} -u ${DB_USER} -p ${DB_NAME}`);
    console.log("============================================================");
  });
}

createBackup();

