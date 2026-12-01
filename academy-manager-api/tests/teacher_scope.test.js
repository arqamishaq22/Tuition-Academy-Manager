import "./test-env.js";
import request from "supertest";
import app from "../src/app.js";
import { testConnection, query } from "../src/config/db.js";

async function runSupertestSuite() {
  console.log("============================================================");
  console.log("🧪 RUNNING TEACHER RBAC & DATA ACCESS SUPERTEST SUITE");
  console.log("============================================================");

  await testConnection();
  console.log("✓ Connected to database.");

  // Helper to login and get token
  async function login(email, password = "Demo@1234") {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });
    
    if (res.status !== 200 || !res.body.data?.accessToken) {
      throw new Error(`Failed to login with ${email}: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return res.body.data.accessToken;
  }

  console.log("\nLogging in users (Owner, T1, T2, T3)...");
  const ownerToken = await login("owner@demo.com");
  const t1Token = await login("hamza@brightfuture.edu.pk");
  const t2Token = await login("usman@brightfuture.edu.pk");
  const t3Token = await login("ayesha@brightfuture.edu.pk");
  console.log("✓ Successfully logged in all 4 test personas.");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAILED: ${message}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 1: T1 cannot read students of another class (returns 404)
  // --------------------------------------------------------------------------
  console.log("\n[Test 1] T1 cannot read students of another class (Class 7 Student ID: 9)...");
  const t1OtherStudentRes = await request(app)
    .get("/api/v1/students/9")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1OtherStudentRes.status === 404, `T1 reading student from unassigned Class 7 returns 404 (Actual: ${t1OtherStudentRes.status})`);

  const t1OwnStudentRes = await request(app)
    .get("/api/v1/students/1")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1OwnStudentRes.status === 200, `T1 reading student from assigned Class 6 returns 200 (Actual: ${t1OwnStudentRes.status})`);
  assert(t1OwnStudentRes.body.data.feeRecords?.length === 0, "T1 does not see fee records for the student");
  assert(t1OwnStudentRes.body.data.monthlyFee === null, "T1 does not see student monthly fee amount");

  // --------------------------------------------------------------------------
  // TEST 2: T1 cannot save marks for another subject (returns 403)
  // --------------------------------------------------------------------------
  console.log("\n[Test 2] T1 cannot save marks for an unassigned subject in Class 6 (Subject ID: 2 English)...");
  const t1SaveForbiddenRes = await request(app)
    .post("/api/v1/exams/1/marks")
    .set("Authorization", `Bearer ${t1Token}`)
    .send({
      subjectId: 2, // English (taught by another teacher / unassigned to T1)
      records: [{ studentId: 1, marksObtained: 85 }],
    });
  assert(t1SaveForbiddenRes.status === 403, `T1 saving marks for unassigned subject returns 403 (Actual: ${t1SaveForbiddenRes.status})`);

  // T1 can save marks for Mathematics (Subject ID: 1)
  await query("UPDATE exams SET status = 'marks_pending' WHERE id = 1");
  const t1SaveAllowedRes = await request(app)
    .post("/api/v1/exams/1/marks")
    .set("Authorization", `Bearer ${t1Token}`)
    .send({
      subjectId: 1, // Mathematics (assigned to T1)
      records: [{ studentId: 1, marksObtained: 48 }],
    });
  assert(t1SaveAllowedRes.status === 200 || t1SaveAllowedRes.status === 201, `T1 saving marks for assigned subject (Mathematics) succeeds with 200/201 (Actual: ${t1SaveAllowedRes.status})`);

  // --------------------------------------------------------------------------
  // TEST 3: T1 sees only 1 subject in exam details & marks response
  // --------------------------------------------------------------------------
  console.log("\n[Test 3] T1 sees only 1 subject in the exam response for Class 6 Exam...");
  const t1ExamRes = await request(app)
    .get("/api/v1/exams/1")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1ExamRes.status === 200, `T1 fetches Exam 1 successfully (Status: ${t1ExamRes.status})`);
  const t1Subjects = t1ExamRes.body.data.subjects;
  assert(t1Subjects.length === 1, `T1 sees exactly 1 subject in exam response (Count: ${t1Subjects.length})`);
  assert(t1Subjects[0]?.subjectName === "Mathematics", `T1 subject is Mathematics (Actual: ${t1Subjects[0]?.subjectName})`);
  assert(t1ExamRes.body.data.summary.average === null, "T1 does not see overall exam average in summary");
  assert(t1ExamRes.body.data.summary.topStudents.length === 0, "T1 does not see top students ranking across unassigned subjects");

  // --------------------------------------------------------------------------
  // TEST 4: T1 gets 403 on fees, fee trends, and full report cards
  // --------------------------------------------------------------------------
  console.log("\n[Test 4] T1 gets 403 Forbidden on fee endpoints and full report card...");
  const t1FeesRes = await request(app)
    .get("/api/v1/fees")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1FeesRes.status === 403, `T1 accessing /api/v1/fees returns 403 (Actual: ${t1FeesRes.status})`);

  const t1FeeTrendRes = await request(app)
    .get("/api/v1/dashboard/fees-trend")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1FeeTrendRes.status === 403, `T1 accessing /api/v1/dashboard/fees-trend returns 403 (Actual: ${t1FeeTrendRes.status})`);

  const t1FeeStatusRes = await request(app)
    .get("/api/v1/dashboard/fee-status")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1FeeStatusRes.status === 403, `T1 accessing /api/v1/dashboard/fee-status returns 403 (Actual: ${t1FeeStatusRes.status})`);

  const t1ReportCardRes = await request(app)
    .get("/api/v1/exams/1/report-card/1")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1ReportCardRes.status === 403, `T1 accessing full report card returns 403 (Actual: ${t1ReportCardRes.status})`);

  // --------------------------------------------------------------------------
  // TEST 5: T2 sees exactly 2 subjects
  // --------------------------------------------------------------------------
  console.log("\n[Test 5] T2 sees exactly 2 subjects (General Science in Class 7, Physics in Class 8)...");
  const t2SubjectsRes = await request(app)
    .get("/api/v1/classes/subjects")
    .set("Authorization", `Bearer ${t2Token}`);
  assert(t2SubjectsRes.status === 200, `T2 fetches subjects with status 200`);
  const t2Subjects = t2SubjectsRes.body.data;
  assert(t2Subjects.length === 2, `T2 sees exactly 2 subjects (Count: ${t2Subjects.length})`);
  const t2Names = t2Subjects.map((s) => s.name).sort();
  assert(JSON.stringify(t2Names) === JSON.stringify(["General Science", "Physics"]), `T2 subjects match ["General Science", "Physics"] (Actual: ${JSON.stringify(t2Names)})`);

  // --------------------------------------------------------------------------
  // TEST 6: T3 sees exactly 3 subjects
  // --------------------------------------------------------------------------
  console.log("\n[Test 6] T3 sees exactly 3 subjects across 2 classes (English & Chemistry in Class 9, Urdu in Class 10)...");
  const t3SubjectsRes = await request(app)
    .get("/api/v1/classes/subjects")
    .set("Authorization", `Bearer ${t3Token}`);
  assert(t3SubjectsRes.status === 200, `T3 fetches subjects with status 200`);
  const t3Subjects = t3SubjectsRes.body.data;
  assert(t3Subjects.length === 3, `T3 sees exactly 3 subjects (Count: ${t3Subjects.length})`);
  const t3Names = t3Subjects.map((s) => s.name).sort();
  assert(JSON.stringify(t3Names) === JSON.stringify(["Chemistry", "English", "Urdu"]), `T3 subjects match ["Chemistry", "English", "Urdu"] (Actual: ${JSON.stringify(t3Names)})`);

  // --------------------------------------------------------------------------
  // TEST 7: Owner still sees everything
  // --------------------------------------------------------------------------
  console.log("\n[Test 7] Owner still sees everything unrestricted...");
  const ownerSubjectsRes = await request(app)
    .get("/api/v1/classes/subjects")
    .set("Authorization", `Bearer ${ownerToken}`);
  assert(ownerSubjectsRes.status === 200, `Owner fetches subjects with status 200`);
  assert(ownerSubjectsRes.body.data.length === 6, `Owner sees all 6 subjects (Count: ${ownerSubjectsRes.body.data.length})`);

  const ownerStudent1 = await request(app)
    .get("/api/v1/students/1")
    .set("Authorization", `Bearer ${ownerToken}`);
  assert(ownerStudent1.status === 200, `Owner can read Class 6 student (Status: 200)`);
  assert(ownerStudent1.body.data.monthlyFee !== null, `Owner sees student monthly fee`);

  const ownerStudent9 = await request(app)
    .get("/api/v1/students/9")
    .set("Authorization", `Bearer ${ownerToken}`);
  assert(ownerStudent9.status === 200, `Owner can read Class 7 student (Status: 200)`);

  const ownerFeesRes = await request(app)
    .get("/api/v1/fees")
    .set("Authorization", `Bearer ${ownerToken}`);
  assert(ownerFeesRes.status === 200, `Owner has full access to /api/v1/fees (Status: 200)`);

  const ownerExamRes = await request(app)
    .get("/api/v1/exams/1")
    .set("Authorization", `Bearer ${ownerToken}`);
  assert(ownerExamRes.status === 200, `Owner fetches Exam 1 with status 200`);
  assert(ownerExamRes.body.data.subjects.length === 2, `Owner sees all 2 subjects configured for Exam 1 (Count: ${ownerExamRes.body.data.subjects.length})`);

  // --------------------------------------------------------------------------
  // TEST 8: Teacher dashboard overview check
  // --------------------------------------------------------------------------
  console.log("\n[Test 8] Checking Teacher Dashboard Overview response...");
  const t1DashboardRes = await request(app)
    .get("/api/v1/dashboard/overview")
    .set("Authorization", `Bearer ${t1Token}`);
  assert(t1DashboardRes.status === 200, `T1 can fetch /api/v1/dashboard/overview (Status: 200)`);
  assert(t1DashboardRes.body.data.fees === null, `T1 dashboard has fees: null (no financial figures)`);
  assert(t1DashboardRes.body.data.teacherInfo?.label.includes("Mathematics"), `T1 dashboard has label with Mathematics (Actual: ${t1DashboardRes.body.data.teacherInfo?.label})`);

  console.log("\n============================================================");
  console.log(`📊 SUPERTEST RUN COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log("============================================================");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runSupertestSuite().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
