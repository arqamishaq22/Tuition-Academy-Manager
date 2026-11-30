import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3407,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'academy_manager'
  });

  const query = `
    SELECT s.id, s.name, s.roll_no, s.class_id, s.monthly_fee, ps.parent_user_id, u.name as parent_name, u.phone as parent_phone
    FROM students s
    LEFT JOIN parent_students ps ON s.id = ps.student_id
    LEFT JOIN users u ON ps.parent_user_id = u.id
    WHERE s.name LIKE 'QA %'
    ORDER BY s.id ASC
  `;
  const [students] = await conn.execute(query);
  console.log('QA Students in DB:');
  console.log(JSON.stringify(students, null, 2));
  await conn.end();
}
check();
