import "./test-env.js";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import { pool, query } from "../src/config/db.js";
import { resetDatabase, createTestToken } from "./setup.js";
import { getCurrentYearMonthKarachi } from "../src/utils/fee.js";

describe("Tuition Academy Manager - Automated Test Suite", () => {
  before(async () => {
    await resetDatabase();
  });

  after(async () => {
    await pool.end();
  });

  // ==========================================================================
  // SUITE 1: AUTHENTICATION MODULE
  // ==========================================================================
  describe("1. Authentication Module", () => {
    const signupData = {
      name: "Tariq Mehmood",
      email: "tariq.owner@apex.edu.pk",
      phone: "03001234567",
      password: "Password123!",
      academyName: "Apex Science Academy",
      city: "Lahore",
      subjects: ["Physics", "Mathematics"],
    };

    let ownerUserId;
    let academyId;
    let refreshTokenCookie;
    let accessToken;

    it("POST /api/v1/auth/signup - creates academy, owner, default settings, and returns tokens", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send(signupData);

      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data.user.id);
      assert.ok(res.body.data.academy.id);
      assert.ok(res.body.data.accessToken);

      ownerUserId = res.body.data.user.id;
      academyId = res.body.data.academy.id;
      accessToken = res.body.data.accessToken;

      const cookies = res.headers["set-cookie"];
      assert.ok(cookies, "Expected set-cookie header for refreshToken");
      refreshTokenCookie = cookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(refreshTokenCookie, "refreshToken cookie must be present");
    });

    it("POST /api/v1/auth/login - valid credentials returns 200 and access token", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: signupData.email,
          password: signupData.password,
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.email, signupData.email);
      assert.ok(res.body.data.accessToken);
    });

    it("POST /api/v1/auth/login - wrong password returns 401 and tracks failed attempts", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: signupData.email,
          password: "WrongPassword999!",
        });

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);

      const [user] = await query("SELECT failed_login_count FROM users WHERE id = :ownerUserId", {
        ownerUserId,
      });
      assert.ok(user.failed_login_count > 0, "failed_login_count must increment");
    });

    it("Account Lockout - 5 consecutive failed attempts locks user account", async () => {
      // Create a dedicated user for lockout testing
      const passwordHash = await bcrypt.hash("Pass12345!", 10);
      const [uRes] = await pool.query(
        `INSERT INTO users (academy_id, name, email, phone, password_hash, role)
         VALUES (:academyId, 'Lockout Target', 'lockout@test.com', '03009999991', :passwordHash, 'staff')`,
        { academyId, passwordHash }
      );
      const testUserId = uRes.insertId;

      for (let i = 0; i < 5; i++) {
        await request(app)
          .post("/api/v1/auth/login")
          .send({ email: "lockout@test.com", password: "BadPassword!" });
      }

      // 6th attempt should now be locked
      const lockedRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "lockout@test.com", password: "BadPassword!" });

      assert.equal(lockedRes.status, 401, "Expected 401 Unauthorized status with lockout notice");
      assert.match(lockedRes.body.message, /locked/i);

      const [lockedUser] = await query("SELECT locked_until FROM users WHERE id = :testUserId", {
        testUserId,
      });
      assert.ok(lockedUser.locked_until, "locked_until timestamp must be set");
    });

    it("POST /api/v1/auth/refresh - rotates refresh token and invalidates previous token", async () => {
      const res = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [refreshTokenCookie]);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data.accessToken);

      const newCookies = res.headers["set-cookie"];
      const newRefreshCookie = newCookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(newRefreshCookie, "New rotated refresh cookie must be issued");

      // Re-using the old refresh cookie must now fail (rotation enforcement)
      const reuseRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [refreshTokenCookie]);

      assert.equal(reuseRes.status, 401, "Old refresh token must be rejected after rotation");
    });

    it("POST /api/v1/auth/logout - revokes refresh token and clears cookie", async () => {
      // First login to get a fresh cookie
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: signupData.email, password: signupData.password });

      const cookie = loginRes.headers["set-cookie"].find((c) => c.startsWith("refreshToken="));

      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("Cookie", [cookie]);

      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.body.success, true);

      // Attempting to use the cookie after logout must fail
      const afterLogoutRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [cookie]);

      assert.equal(afterLogoutRes.status, 401);
    });
  });

  // ==========================================================================
  // SUITE 2: MULTI-TENANT ISOLATION (ACADEMY A vs ACADEMY B)
  // ==========================================================================
  describe("2. Multi-Tenant Isolation (6 Endpoints)", () => {
    let academyAId, tokenOwnerA;
    let academyBId, tokenOwnerB;
    let studentAId, classAId, examAId, feeAId;

    before(async () => {
      // Seed Academy A
      const [acadARes] = await pool.query(
        "INSERT INTO academies (name, slug) VALUES ('Alpha Academy', 'alpha-acad')"
      );
      academyAId = acadARes.insertId;

      const hashA = await bcrypt.hash("Pass12345!", 10);
      const [userARes] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'owner')",
        [academyAId, "Owner Alpha", "owner@alpha.com", hashA]
      );
      tokenOwnerA = createTestToken({ id: userARes.insertId, academyId: academyAId, role: "owner" });

      const [classARes] = await pool.query(
        "INSERT INTO classes (academy_id, name, monthly_fee, capacity) VALUES (?, 'Class 10-A', 4000, 30)",
        [academyAId]
      );
      classAId = classARes.insertId;

      const [studentARes] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date) VALUES (?, ?, 'A-101', 'Hamza Alpha', 'Farooq', '03001111111', 4000, CURDATE())",
        [academyAId, classAId]
      );
      studentAId = studentARes.insertId;

      const [feeARes] = await pool.query(
        "INSERT INTO fees (academy_id, student_id, month, year, amount, paid_amount, status, due_date) VALUES (?, ?, 11, 2026, 4000, 0, 'pending', '2026-11-10')",
        [academyAId, studentAId]
      );
      feeAId = feeARes.insertId;

      const [examARes] = await pool.query(
        "INSERT INTO exams (academy_id, class_id, name, exam_type, start_date) VALUES (?, ?, 'Midterms', 'term', '2026-11-20')",
        [academyAId, classAId]
      );
      examAId = examARes.insertId;

      // Seed Academy B
      const [acadBRes] = await pool.query(
        "INSERT INTO academies (name, slug) VALUES ('Beta Academy', 'beta-acad')"
      );
      academyBId = acadBRes.insertId;

      const hashB = await bcrypt.hash("Pass12345!", 10);
      const [userBRes] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'owner')",
        [academyBId, "Owner Beta", "owner@beta.com", hashB]
      );
      tokenOwnerB = createTestToken({ id: userBRes.insertId, academyId: academyBId, role: "owner" });
    });

    it("Endpoint 1: GET /api/v1/students/:id - Academy B cannot read Academy A's student", async () => {
      const res = await request(app)
        .get(`/api/v1/students/${studentAId}`)
        .set("Authorization", `Bearer ${tokenOwnerB}`);

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant student read");
    });

    it("Endpoint 2: PUT /api/v1/students/:id - Academy B cannot update Academy A's student", async () => {
      const res = await request(app)
        .put(`/api/v1/students/${studentAId}`)
        .set("Authorization", `Bearer ${tokenOwnerB}`)
        .send({ name: "Hacked Name" });

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant student update");

      // Verify DB record unchanged
      const [student] = await query("SELECT name FROM students WHERE id = :studentAId", { studentAId });
      assert.equal(student.name, "Hamza Alpha");
    });

    it("Endpoint 3: DELETE /api/v1/students/:id - Academy B cannot delete Academy A's student", async () => {
      const res = await request(app)
        .delete(`/api/v1/students/${studentAId}`)
        .set("Authorization", `Bearer ${tokenOwnerB}`);

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant student delete");

      const [student] = await query("SELECT deleted_at FROM students WHERE id = :studentAId", { studentAId });
      assert.equal(student.deleted_at, null);
    });

    it("Endpoint 4: GET /api/v1/fees/student/:studentId - Academy B cannot read Academy A's student fees", async () => {
      const res = await request(app)
        .get(`/api/v1/fees/student/${studentAId}`)
        .set("Authorization", `Bearer ${tokenOwnerB}`);

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant fee ledger read");
    });

    it("Endpoint 5: POST /api/v1/fees/payments - Academy B cannot collect payment for Academy A's fee", async () => {
      const res = await request(app)
        .post("/api/v1/fees/payments")
        .set("Authorization", `Bearer ${tokenOwnerB}`)
        .send({
          feeId: feeAId,
          amount: 2000,
          method: "cash",
        });

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant fee payment");
    });

    it("Endpoint 6: GET /api/v1/exams/:id - Academy B cannot read Academy A's exam details", async () => {
      const res = await request(app)
        .get(`/api/v1/exams/${examAId}`)
        .set("Authorization", `Bearer ${tokenOwnerB}`);

      assert.equal(res.status, 404, "Must return 404 Not Found for cross-tenant exam read");
    });
  });

  // ==========================================================================
  // SUITE 3: ROLE-BASED ACCESS CONTROL (RBAC)
  // ==========================================================================
  describe("3. Role-Based Access Control", () => {
    let teacherToken, parentToken, parentUserId, childStudentId, otherStudentId;

    before(async () => {
      const [acad] = await pool.query(
        "INSERT INTO academies (name, slug) VALUES ('Role Test Academy', 'role-acad')"
      );
      const acadId = acad.insertId;

      // Teacher user
      const [tUser] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, 'Sir Bilal', 'bilal.teacher@role.com', 'hash', 'teacher')",
        [acadId]
      );
      teacherToken = createTestToken({ id: tUser.insertId, academyId: acadId, role: "teacher" });

      // Parent user
      const [pUser] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, 'Parent Aslam', 'aslam.parent@role.com', 'hash', 'parent')",
        [acadId]
      );
      parentUserId = pUser.insertId;
      parentToken = createTestToken({ id: parentUserId, academyId: acadId, role: "parent" });

      // Class
      const [cls] = await pool.query(
        "INSERT INTO classes (academy_id, name, monthly_fee) VALUES (?, 'Class 9', 3000)",
        [acadId]
      );

      // Student 1 (Parent Aslam's child)
      const [s1] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date) VALUES (?, ?, '901', 'Zaid Aslam', 'Aslam', '03002222222', 3000, CURDATE())",
        [acadId, cls.insertId]
      );
      childStudentId = s1.insertId;

      await pool.query(
        "INSERT INTO parent_students (parent_user_id, student_id) VALUES (?, ?)",
        [parentUserId, childStudentId]
      );

      // Student 2 (Belongs to someone else)
      const [s2] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date) VALUES (?, ?, '902', 'Usman Other', 'Other', '03003333333', 3000, CURDATE())",
        [acadId, cls.insertId]
      );
      otherStudentId = s2.insertId;
    });

    it("Teacher cannot access fee endpoints (returns 403)", async () => {
      const res = await request(app)
        .get("/api/v1/fees")
        .set("Authorization", `Bearer ${teacherToken}`);

      assert.equal(res.status, 403, "Teacher accessing fees must be blocked with 403 Forbidden");
    });

    it("Parent cannot access staff/management endpoints (returns 403)", async () => {
      const res = await request(app)
        .get("/api/v1/dashboard/overview")
        .set("Authorization", `Bearer ${parentToken}`);

      assert.equal(res.status, 403, "Parent accessing dashboard must be blocked with 403 Forbidden");
    });

    it("Parent cannot access exam result or report-card routes (returns 403)", async () => {
      const endpoints = [
        `/api/v1/exams/student/${otherStudentId}/results`,
        "/api/v1/exams/1/results",
        `/api/v1/exams/1/report-card/${otherStudentId}`,
      ];

      for (const endpoint of endpoints) {
        const res = await request(app)
          .get(endpoint)
          .set("Authorization", `Bearer ${parentToken}`);

        assert.equal(
          res.status,
          403,
          `Parent accessing ${endpoint} must be blocked with 403 Forbidden (got ${res.status})`
        );
      }
    });

    it("Parent cannot view another parent's child details (returns 404)", async () => {
      const res = await request(app)
        .get(`/api/v1/parent/children/${otherStudentId}/summary`)
        .set("Authorization", `Bearer ${parentToken}`);

      assert.equal(res.status, 404, "Parent accessing unlinked child must return 404 Not Found");
    });

    it("Parent can view their own child details (returns 200)", async () => {
      const res = await request(app)
        .get(`/api/v1/parent/children/${childStudentId}/summary`)
        .set("Authorization", `Bearer ${parentToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.student.id, childStudentId);
    });
  });

  // ==========================================================================
  // SUITE 4: FEES MODULE & CONCURRENCY
  // ==========================================================================
  describe("4. Fee Management Lifecycle & Concurrency", () => {
    let acadId, ownerToken, studentId, classId;
    // Always use next month in Asia/Karachi so the due date (day 28) is strictly in the future on any run date
    const currentKarachi = getCurrentYearMonthKarachi();
    const feeMonth = currentKarachi.month === 12 ? 1 : currentKarachi.month + 1;
    const feeYear = currentKarachi.month === 12 ? currentKarachi.year + 1 : currentKarachi.year;

    before(async () => {
      const [acad] = await pool.query(
        "INSERT INTO academies (name, slug, fee_due_day) VALUES ('Fee Test Academy', 'fee-acad', 28)"
      );
      acadId = acad.insertId;

      const [user] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, 'Owner Fee', 'owner@fee.com', 'hash', 'owner')",
        [acadId]
      );
      ownerToken = createTestToken({ id: user.insertId, academyId: acadId, role: "owner" });

      const [cls] = await pool.query(
        "INSERT INTO classes (academy_id, name, monthly_fee) VALUES (?, 'Class 10', 5000)",
        [acadId]
      );
      classId = cls.insertId;

      const [std] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date, status) VALUES (?, ?, 'F-01', 'Danish Fee', 'Rashid', '03004444444', 5000, CURDATE(), 'active')",
        [acadId, classId]
      );
      studentId = std.insertId;
    });

    it("Fee Generation Idempotency - running generate twice creates 0 duplicates", async () => {
      // First generation
      const res1 = await request(app)
        .post("/api/v1/fees/generate")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ month: feeMonth, year: feeYear });

      assert.equal(res1.status, 201);
      assert.ok(res1.body.data.created >= 1);

      // Second generation for identical month and year
      const res2 = await request(app)
        .post("/api/v1/fees/generate")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ month: feeMonth, year: feeYear });

      assert.equal(res2.status, 201);
      assert.equal(res2.body.data.created, 0, "Second generation must produce 0 new invoices");
    });

    it("Partial Payment then Full Payment - status transitions pending -> partial -> paid", async () => {
      const feeRows = await query(
        "SELECT id FROM fees WHERE student_id = :studentId AND month = :feeMonth AND year = :feeYear",
        { studentId, feeMonth, feeYear }
      );
      const feeId = feeRows[0].id;

      // 1. Partial payment: 2,000 out of 5,000
      const partRes = await request(app)
        .post("/api/v1/fees/payments")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ feeId, amount: 2000, method: "cash" });

      assert.equal(partRes.status, 201);
      assert.equal(partRes.body.data.updatedFee.status, "partial");
      assert.equal(partRes.body.data.updatedFee.balance, 3000);

      // 2. Full payment: remaining 3,000
      const fullRes = await request(app)
        .post("/api/v1/fees/payments")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ feeId, amount: 3000, method: "easypaisa" });

      assert.equal(fullRes.status, 201);
      assert.equal(fullRes.body.data.updatedFee.status, "paid");
      assert.equal(fullRes.body.data.updatedFee.balance, 0);
    });

    it("Overpayment rejection - paying more than balance returns 400", async () => {
      const feeRows = await query(
        "SELECT id FROM fees WHERE student_id = :studentId AND month = :feeMonth AND year = :feeYear",
        { studentId, feeMonth, feeYear }
      );
      const feeId = feeRows[0].id;

      const overRes = await request(app)
        .post("/api/v1/fees/payments")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ feeId, amount: 500, method: "cash" });

      assert.equal(overRes.status, 400, "Must reject payment exceeding balance");
    });

    it("Payment Reversal - Owner can reverse payment, restoring balance", async () => {
      // Find the last payment
      const pmtRows = await query(
        "SELECT id, amount, fee_id FROM payments WHERE student_id = :studentId ORDER BY id DESC LIMIT 1",
        { studentId }
      );
      const paymentId = pmtRows[0].id;

      const revRes = await request(app)
        .delete(`/api/v1/fees/payments/${paymentId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ reason: "Cheque bounced / returned" });

      assert.equal(revRes.status, 200);
      assert.equal(revRes.body.success, true);
      assert.equal(revRes.body.data.updatedFee.status, "partial");
      assert.equal(revRes.body.data.updatedFee.balance, 3000);
    });

    it("Concurrent Payments - row locks prevent race condition overpayment", async () => {
      // Remaining balance on fee is 3,000.
      // Fire two concurrent payment requests of 2,500 each.
      // Total would be 5,000, which exceeds 3,000.
      // Exactly ONE request must succeed (leaving 500), and the second must be rejected (exceeds balance).
      const feeRows = await query(
        "SELECT id FROM fees WHERE student_id = :studentId AND month = :feeMonth AND year = :feeYear",
        { studentId, feeMonth, feeYear }
      );
      const feeId = feeRows[0].id;

      const payAttempt = () =>
        request(app)
          .post("/api/v1/fees/payments")
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({ feeId, amount: 2500, method: "jazzcash" });

      const [res1, res2] = await Promise.all([payAttempt(), payAttempt()]);

      const statuses = [res1.status, res2.status];
      const has201 = statuses.includes(201);
      const has400 = statuses.includes(400);

      assert.ok(has201, "One concurrent payment must succeed");
      assert.ok(has400, "Conflicting concurrent payment must be rejected with 400");
    });
  });

  // ==========================================================================
  // SUITE 5: ATTENDANCE MODULE
  // ==========================================================================
  describe("5. Attendance Module", () => {
    let acadId, ownerToken, classId, studentId;

    before(async () => {
      const [acad] = await pool.query(
        "INSERT INTO academies (name, slug) VALUES ('Attendance Academy', 'att-acad')"
      );
      acadId = acad.insertId;

      const [user] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, 'Owner Att', 'att@owner.com', 'hash', 'owner')",
        [acadId]
      );
      ownerToken = createTestToken({ id: user.insertId, academyId: acadId, role: "owner" });

      const [cls] = await pool.query(
        "INSERT INTO classes (academy_id, name, monthly_fee) VALUES (?, 'Class 8', 2500)",
        [acadId]
      );
      classId = cls.insertId;

      const [std] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date, status) VALUES (?, ?, '801', 'Saad Att', 'Father', '03005555555', 2500, CURDATE(), 'active')",
        [acadId, classId]
      );
      studentId = std.insertId;
    });

    it("Future date attendance is rejected with 400", async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 2);
      const futureDate = tomorrow.toISOString().slice(0, 10);

      const res = await request(app)
        .post("/api/v1/attendance/mark")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          classId,
          date: futureDate,
          records: [{ studentId, status: "present" }],
        });

      assert.equal(res.status, 400, "Future attendance date must be rejected");
    });

    it("Saving attendance twice updates existing record without duplicates", async () => {
      const today = new Date().toISOString().slice(0, 10);

      // Save 1: present
      const res1 = await request(app)
        .post("/api/v1/attendance/mark")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          classId,
          date: today,
          records: [{ studentId, status: "present" }],
        });

      assert.equal(res1.status, 201);

      // Save 2: update to late
      const res2 = await request(app)
        .post("/api/v1/attendance/mark")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          classId,
          date: today,
          records: [{ studentId, status: "late" }],
        });

      assert.equal(res2.status, 201);

      // Verify exactly ONE record exists with status 'late'
      const attRows = await query(
        "SELECT id, status FROM attendance WHERE student_id = :studentId AND date = :today",
        { studentId, today }
      );

      assert.equal(attRows.length, 1, "Must have exactly 1 record, not duplicate");
      assert.equal(attRows[0].status, "late", "Status must be updated to 'late'");
    });
  });

  // ==========================================================================
  // SUITE 6: EXAMS MODULE
  // ==========================================================================
  describe("6. Exams Module (Marks, Validation & Dense Ranking)", () => {
    let acadId, ownerToken, classId, subjectId, examId, student1Id, student2Id;

    before(async () => {
      const [acad] = await pool.query(
        "INSERT INTO academies (name, slug) VALUES ('Exam Academy', 'exam-acad')"
      );
      acadId = acad.insertId;

      const [user] = await pool.query(
        "INSERT INTO users (academy_id, name, email, password_hash, role) VALUES (?, 'Owner Exam', 'exam@owner.com', 'hash', 'owner')",
        [acadId]
      );
      ownerToken = createTestToken({ id: user.insertId, academyId: acadId, role: "owner" });

      const [cls] = await pool.query(
        "INSERT INTO classes (academy_id, name, monthly_fee) VALUES (?, 'Class 10-Science', 4500)",
        [acadId]
      );
      classId = cls.insertId;

      const [subj] = await pool.query(
        "INSERT INTO subjects (academy_id, name) VALUES (?, 'Chemistry')",
        [acadId]
      );
      subjectId = subj.insertId;

      const [s1] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date, status) VALUES (?, ?, 'EX-01', 'Ali First', 'Father', '03006666661', 4500, CURDATE(), 'active')",
        [acadId, classId]
      );
      student1Id = s1.insertId;

      const [s2] = await pool.query(
        "INSERT INTO students (academy_id, class_id, roll_no, name, father_name, parent_phone, monthly_fee, admission_date, status) VALUES (?, ?, 'EX-02', 'Basit Tied', 'Father', '03006666662', 4500, CURDATE(), 'active')",
        [acadId, classId]
      );
      student2Id = s2.insertId;

      // Create Exam
      const examRes = await request(app)
        .post("/api/v1/exams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          classId,
          name: "Annual Chemistry Exam",
          examType: "final_term",
          startDate: "2026-11-25",
          subjects: [{ subjectId, totalMarks: 100, passingMarks: 40 }],
        });

      assert.equal(examRes.status, 201, `Failed to create exam: ${JSON.stringify(examRes.body)}`);
      examId = examRes.body.data.id;
    });

    it("Marks above totalMarks are rejected with 400", async () => {
      const res = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          subjectId,
          records: [{ studentId: student1Id, marksObtained: 105 }], // Exceeds 100
        });

      assert.equal(res.status, 400, "Marks obtained > totalMarks must be rejected");
    });

    it("Publish blocked when subject marks are missing", async () => {
      const res = await request(app)
        .post(`/api/v1/exams/${examId}/publish`)
        .set("Authorization", `Bearer ${ownerToken}`);

      assert.equal(res.status, 400, "Publishing exam with missing marks must be blocked");
    });

    it("Ranking with ties: identical marks result in identical rank", async () => {
      // Enter identical marks (85 each) for both students
      const marksRes = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          subjectId,
          records: [
            { studentId: student1Id, marksObtained: 85 },
            { studentId: student2Id, marksObtained: 85 },
          ],
        });

      assert.equal(marksRes.status, 200);

      // Now publish exam
      const pubRes = await request(app)
        .post(`/api/v1/exams/${examId}/publish`)
        .set("Authorization", `Bearer ${ownerToken}`);

      assert.equal(pubRes.status, 200);

      // Fetch results
      const resultsRes = await request(app)
        .get(`/api/v1/exams/${examId}/results`)
        .set("Authorization", `Bearer ${ownerToken}`);

      assert.equal(resultsRes.status, 200);
      const results = resultsRes.body.data.results;

      assert.equal(results.length, 2);
      assert.equal(results[0].position, 1);
      assert.equal(results[1].position, 1, "Students with identical percentage must share identical rank");
    });
  });
});
