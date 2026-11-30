import mysql from 'mysql2/promise';

async function check() {
  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    port: 3407,
    user: 'root',
    password: '',
    database: 'academy_manager'
  });

  const [teachers] = await conn.execute(
    `SELECT t.id, t.user_id, t.name, t.phone, t.qualification, u.email 
     FROM teachers t 
     LEFT JOIN users u ON t.user_id = u.id 
     ORDER BY t.id DESC LIMIT 10`
  );
  console.log('Teachers:', teachers);

  const [seedTeachers] = await conn.execute(
    `SELECT id, name, email, role, phone FROM users WHERE role = 'teacher'`
  );
  console.log('Seed Teacher Users:', seedTeachers);

  await conn.end();
}
check();
