import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, "../src");

const businessTables = [
  "students",
  "classes",
  "teachers",
  "attendance",
  "fees",
  "fee_payments",
  "exams",
  "exam_subjects",
  "marks",
  "notices",
  "reminder_logs",
  "academies",
  "users",
];

function getAllFiles(dir, ext = ".js") {
  let files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(getAllFiles(fullPath, ext));
    } else if (entry.name.endsWith(ext)) {
      files.push(fullPath);
    }
  }
  return files;
}

console.log("==========================================================");
console.log("TENANT ISOLATION & SQL AUDIT SCANNER");
console.log("==========================================================\n");

const jsFiles = getAllFiles(srcDir);
const findings = [];
const stringConcatFindings = [];

for (const file of jsFiles) {
  const relPath = path.relative(path.resolve(__dirname, ".."), file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split("\n");

  // 1. Search for template literals or concatenation inside SQL queries
  const sqlBacktickRegex = /`\s*(SELECT|INSERT|UPDATE|DELETE)[\s\S]*?`/gi;
  let match;
  while ((match = sqlBacktickRegex.exec(content)) !== null) {
    const sqlBlock = match[0];
    const lineNum = content.substring(0, match.index).split("\n").length;

    // Check for ${...} inside sql block
    const interpRegex = /\$\{([^}]+)\}/g;
    let interpMatch;
    while ((interpMatch = interpRegex.exec(sqlBlock)) !== null) {
      const expr = interpMatch[1].trim();
      // Whitelist safe SQL clauses (e.g. whereSql, orderBySql, pagination, joined IDs)
      const isKnownSafeClause =
        expr.includes("whereSql") ||
        expr.includes("orderSql") ||
        expr.includes("orderBySql") ||
        expr.includes("sortBySql") ||
        expr.includes("whereClauses") ||
        expr.includes(".join(") ||
        expr.includes("groupBy") ||
        expr.includes("groupSql");

      stringConcatFindings.push({
        file: relPath,
        line: lineNum,
        expression: expr,
        isKnownSafeClause,
      });
    }
  }

  // 2. Search for UPDATE / DELETE statements without academy_id
  const updateDeleteRegex = /`\s*(UPDATE|DELETE)\s+([\s\S]*?)`/gi;
  while ((match = updateDeleteRegex.exec(content)) !== null) {
    const stmt = match[0];
    const op = match[1].toUpperCase();
    const lineNum = content.substring(0, match.index).split("\n").length;

    // Check if statement touches a business table (except academies by id or users by id where applicable)
    const hasBusinessTable = businessTables.some((t) =>
      new RegExp(`\\b${t}\\b`, "i").test(stmt)
    );

    if (hasBusinessTable) {
      const hasAcademyId = /academy_id\s*(=|IN)\s*:academyId/i.test(stmt);
      const isParentStudents = /parent_students/i.test(stmt);
      const isTokens = /refresh_tokens/i.test(stmt);
      const isSystemAdmin = /academies\s+SET/i.test(stmt); // updates to academy itself uses id = :academyId

      if (!hasAcademyId && !isParentStudents && !isTokens) {
        findings.push({
          file: relPath,
          line: lineNum,
          operation: op,
          snippet: stmt.replace(/\s+/g, " ").substring(0, 100) + "...",
        });
      }
    }
  }
}

console.log("1. Potential SQL Interpolations Found:");
if (stringConcatFindings.length === 0) {
  console.log("   ✓ Zero SQL string interpolations found.");
} else {
  stringConcatFindings.forEach((f) => {
    const tag = f.isKnownSafeClause ? "[SAFE CLAUSE]" : "[REVIEW NEEDED]";
    console.log(`   ${tag} ${f.file}:${f.line} -> \${${f.expression}}`);
  });
}

console.log("\n2. UPDATE / DELETE queries without explicit academy_id:");
if (findings.length === 0) {
  console.log("   ✓ All UPDATE and DELETE statements include academy_id.");
} else {
  findings.forEach((f) => {
    console.log(`   [ATTENTION] ${f.file}:${f.line} [${f.operation}] ${f.snippet}`);
  });
}

console.log("\nScan complete.");

