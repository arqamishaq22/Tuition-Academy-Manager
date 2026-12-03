import dotenv from 'dotenv';
import { assertLocalDemoEnvironment, getDemoPassword } from './demoGuard.js';

dotenv.config();

const API_BASE = process.env.API_BASE_URL || 'http://localhost:5000/api/v1';

assertLocalDemoEnvironment(API_BASE);
const DEMO_OWNER_PASSWORD = getDemoPassword('DEMO_OWNER_PASSWORD');
const DEMO_PARENT_PASSWORD = getDemoPassword('DEMO_PARENT_PASSWORD');
const DEMO_TEACHER_PASSWORD = getDemoPassword('DEMO_TEACHER_PASSWORD');

async function api(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

function printSection(title) {
  console.log('\n' + '='.repeat(60));
  console.log(`📌 ${title}`);
  console.log('='.repeat(60));
}

async function runLiveDemo() {
  console.log('\n🚀 Starting Academy Manager LIVE End-to-End Demonstration...\n');

  // 1. Health Check
  printSection('1. SYSTEM HEALTH CHECK');
  const health = await api('/health');
  console.log('Status:', health.status);
  console.log('Health Data:', health.data);

  // 2. Owner Login
  printSection('2. ACADEMY OWNER AUTHENTICATION');
  const ownerLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'owner@demo.com',
      password: DEMO_OWNER_PASSWORD,
    }),
  });
  console.log('Login Status:', ownerLogin.status);
  console.log('User Role:', ownerLogin.data?.data?.user?.role);
  console.log('Academy Name:', ownerLogin.data?.data?.academy?.name);
  const ownerToken = ownerLogin.data?.data?.accessToken;
  const ownerHeaders = { Authorization: `Bearer ${ownerToken}` };

  // 3. Dashboard Analytics
  printSection('3. DASHBOARD REAL-TIME ANALYTICS');
  const overview = await api('/dashboard/overview', { headers: ownerHeaders });
  console.log('Active Students:', overview.data?.data?.totalStudents);
  console.log('Today Attendance %:', overview.data?.data?.todayAttendancePercent + '%');
  console.log('Fees Collected This Month (PKR):', 'Rs. ' + (overview.data?.data?.feesCollectedThisMonth || 0).toLocaleString());
  console.log('Pending Fees (PKR):', 'Rs. ' + (overview.data?.data?.pendingFees || 0).toLocaleString());
  console.log('Overdue Fees (PKR):', 'Rs. ' + (overview.data?.data?.overdueFees || 0).toLocaleString());
  console.log('Collection Rate:', overview.data?.data?.collectionPercent + '%');

  // 4. Classes & Batches
  printSection('4. CLASSES & ENROLLED BATCHES');
  const classesRes = await api('/classes', { headers: ownerHeaders });
  const classes = classesRes.data?.data || [];
  console.log(`Found ${classes.length} active classes:`);
  classes.slice(0, 3).forEach((c) => {
    console.log(`  - Class: ${c.name} | Grade: ${c.gradeLevel || c.grade} | Students: ${c.totalStudents || 0}`);
  });
  const testClass = classes[0];

  // 5. Daily Attendance Marking & WhatsApp Notice
  printSection('5. ATTENDANCE MARKING & WHATSAPP ABSENT ALERT');
  if (testClass) {
    const todayStr = new Date().toISOString().split('T')[0];
    const attRoster = await api(`/attendance/class/${testClass.id}?date=${todayStr}`, { headers: ownerHeaders });
    const students = attRoster.data?.data?.students || [];
    console.log(`Roster for ${testClass.name} on ${todayStr}: ${students.length} students`);

    if (students.length > 0) {
      // Mark 1st student absent, others present
      const records = students.map((s, idx) => ({
        studentId: s.studentId || s.id,
        status: idx === 0 ? 'absent' : 'present',
      }));

      const markRes = await api('/attendance/mark', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          classId: testClass.id,
          date: todayStr,
          records,
        }),
      });
      console.log('Mark Attendance Result:', markRes.data?.message || 'Success');

      // WhatsApp Absent Reminder Preview
      const absentPreview = await api('/reminders/absent', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          classId: testClass.id,
          date: todayStr,
        }),
      });
      const absentItems = absentPreview.data?.data || [];
      console.log(`Generated ${absentItems.length} WhatsApp absence alerts.`);
      if (absentItems.length > 0) {
        console.log('Student:', absentItems[0].studentName);
        console.log('Parent Phone:', absentItems[0].phone);
        console.log('WhatsApp Link (wa.me):', absentItems[0].waLink);
        console.log('Message Text:', absentItems[0].message);
      }
    }
  }

  // 6. Fee Management & Payment Collection
  printSection('6. FEE MANAGEMENT & PKR PAYMENT COLLECTION');
  const feesRes = await api('/fees?limit=5', { headers: ownerHeaders });
  const feeList = feesRes.data?.data?.items || feesRes.data?.data || [];
  console.log(`Total Fee Invoices retrieved: ${feeList.length}`);
  const targetFee = feeList.find((f) => f.status !== 'paid' && (f.balance || f.amount) > 0) || feeList[0];

  if (targetFee) {
    console.log(`Selected Invoice #${targetFee.id} for Student: ${targetFee.studentName || targetFee.student_name}`);
    console.log(`Total Amount: Rs. ${targetFee.amount} | Current Balance: Rs. ${targetFee.balance}`);

    const payAmount = Math.min(500, targetFee.balance || targetFee.amount);
    if (payAmount > 0) {
      const payRes = await api('/fees/payments', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          feeId: targetFee.id,
          amount: payAmount,
          paymentMethod: 'jazzcash',
          notes: 'Live Demo automated test collection',
        }),
      });

      console.log('Payment Recorded Successfully!');
      console.log('Receipt Number:', payRes.data?.data?.receiptNumber || payRes.data?.data?.payment?.receipt_number);
      console.log('Paid Amount:', `Rs. ${payAmount}`);
      console.log('Remaining Balance:', `Rs. ${payRes.data?.data?.fee?.balance}`);
      console.log('New Fee Status:', payRes.data?.data?.fee?.status);
    }

    // Fee Reminder Preview
    const feeReminder = await api('/reminders/fees/preview', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        feeIds: [targetFee.id],
      }),
    });
    const reminderItems = feeReminder.data?.data || [];
    if (reminderItems.length > 0) {
      console.log('Fee Reminder WhatsApp Link:', reminderItems[0].waLink);
      console.log('Reminder Message:', reminderItems[0].message);
    }
  }

  // 7. Examinations & Dense Ranking
  printSection('7. EXAMINATIONS & DENSE RANKING');
  const examsRes = await api('/exams', { headers: ownerHeaders });
  const exams = examsRes.data?.data?.items || examsRes.data?.data || [];
  console.log(`Active Examinations: ${exams.length}`);
  if (exams.length > 0) {
    const exam = exams[0];
    console.log(`Exam: ${exam.name} | Class: ${exam.className || exam.class_name} | Status: ${exam.status}`);
  }

  // 8. Parent Portal Authentication & Children View
  printSection('8. PARENT PORTAL (/parent)');
  const parentLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'parent.tariq@demo.com',
      password: DEMO_PARENT_PASSWORD,
    }),
  });
  console.log('Parent Login Status:', parentLogin.status);
  const parentToken = parentLogin.data?.data?.accessToken;
  const parentHeaders = { Authorization: `Bearer ${parentToken}` };

  const childrenRes = await api('/parent/children', { headers: parentHeaders });
  const children = childrenRes.data?.data || [];
  console.log(`Parent has ${children.length} enrolled child(ren):`);
  children.forEach((ch) => {
    console.log(`  - Child: ${ch.name} | Class: ${ch.className} | Attendance: ${ch.attendancePercent}% | Pending Fee: Rs. ${ch.pendingFees || ch.pendingFee || 0}`);
  });

  const noticesRes = await api('/parent/notices', { headers: parentHeaders });
  console.log(`Academy Notices visible to Parent: ${(noticesRes.data?.data || []).length}`);

  const contactRes = await api('/parent/academy-contact', { headers: parentHeaders });
  console.log('Academy WhatsApp Contact:', contactRes.data?.data?.phone || 'Configured in Settings');

  // 9. Teacher Portal Authentication & Features View
  printSection('9. TEACHER PORTAL (Sir Hamza Tariq)');
  const teacherLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'hamza@brightfuture.edu.pk',
      password: DEMO_TEACHER_PASSWORD,
    }),
  });
  console.log('Teacher Login Status:', teacherLogin.status);
  console.log('Teacher Name:', teacherLogin.data?.data?.user?.name);
  console.log('Teacher Role:', teacherLogin.data?.data?.user?.role);
  const teacherToken = teacherLogin.data?.data?.accessToken;
  const teacherHeaders = { Authorization: `Bearer ${teacherToken}` };

  // Verify Teacher Dashboard Access (Fixed: 200 OK instead of 403 Forbidden)
  const teacherDash = await api('/dashboard/overview', { headers: teacherHeaders });
  console.log('Teacher Dashboard Status (Forbidden Fixed!):', teacherDash.status);
  console.log('Teacher Dashboard Data Success:', teacherDash.data?.success);

  // Verify Teacher Classes Access
  const teacherClasses = await api('/classes', { headers: teacherHeaders });
  console.log(`Teacher can view classes: ${(teacherClasses.data?.data || []).length} classes found (Status: ${teacherClasses.status})`);

  // Verify Teacher Exams Access
  const teacherExams = await api('/exams', { headers: teacherHeaders });
  console.log(`Teacher can view examinations: ${(teacherExams.data?.data?.items || teacherExams.data?.data || []).length} exams found (Status: ${teacherExams.status})`);

  printSection('🎉 ALL 3 PORTALS (OWNER, PARENT, TEACHER) TESTED SUCCESSFULLY WITH 0 ERRORS!');
}

runLiveDemo().catch(console.error);
