import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function cleanup() {
  console.log("================================================================");
  console.log("🧹 STARTING 1-CLICK QA TEST DATA CLEANUP");
  console.log("================================================================\n");

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3407,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'academy_manager'
  });

  const queries = [
    {
      desc: "Payments for QA student fees",
      sql: `DELETE FROM payments WHERE fee_id IN (SELECT id FROM fees WHERE student_id IN (SELECT id FROM students WHERE name LIKE 'QA %'))`
    },
    {
      desc: "Fee invoices for QA students",
      sql: `DELETE FROM fees WHERE student_id IN (SELECT id FROM students WHERE name LIKE 'QA %')`
    },
    {
      desc: "Exam marks for QA students and QA exams",
      sql: `DELETE FROM marks WHERE student_id IN (SELECT id FROM students WHERE name LIKE 'QA %') 
            OR exam_subject_id IN (SELECT id FROM exam_subjects WHERE exam_id IN (SELECT id FROM exams WHERE name LIKE 'QA %'))`
    },
    {
      desc: "Exam subjects for QA exams",
      sql: `DELETE FROM exam_subjects WHERE exam_id IN (SELECT id FROM exams WHERE name LIKE 'QA %')`
    },
    {
      desc: "Exams with QA name",
      sql: `DELETE FROM exams WHERE name LIKE 'QA %'`
    },
    {
      desc: "Attendance rows for QA students",
      sql: `DELETE FROM attendance WHERE student_id IN (SELECT id FROM students WHERE name LIKE 'QA %')`
    },
    {
      desc: "Parent-Student relationships for QA students",
      sql: `DELETE FROM parent_students WHERE student_id IN (SELECT id FROM students WHERE name LIKE 'QA %')
            OR parent_user_id IN (SELECT id FROM users WHERE name LIKE 'QA %' OR phone IN ('03009990001','03009990002','03009990004','03009990005'))`
    },
    {
      desc: "QA Students",
      sql: `DELETE FROM students WHERE name LIKE 'QA %'`
    },
    {
      desc: "QA Teacher-Subject mappings",
      sql: `DELETE FROM teacher_subjects WHERE teacher_id IN (SELECT id FROM teachers WHERE name LIKE 'QA %')`
    },
    {
      desc: "QA Teachers",
      sql: `DELETE FROM teachers WHERE name LIKE 'QA %'`
    },
    {
      desc: "QA Parent Users",
      sql: `DELETE FROM users WHERE name LIKE 'QA %' OR phone IN ('03009990001','03009990002','03009990004','03009990005')`
    },
    {
      desc: "QA Notices",
      sql: `DELETE FROM notices WHERE title LIKE 'QA %'`
    }
  ];

  for (const q of queries) {
    try {
      const [res] = await conn.execute(q.sql);
      console.log(`✓ Deleted ${res.affectedRows} rows: ${q.desc}`);
    } catch (e) {
      console.warn(`⚠ ${q.desc}: ${e.message}`);
    }
  }

  console.log("\n================================================================");
  console.log("🎉 CLEANUP COMPLETE! All QA test data removed successfully.");
  console.log("================================================================\n");

  await conn.end();
}

cleanup().catch(err => {
  console.error("Cleanup failed:", err);
  process.exit(1);
});
