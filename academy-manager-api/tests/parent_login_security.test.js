import "./test-env.js";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import { pool, query } from "../src/config/db.js";
import { resetDatabase, createTestToken } from "./setup.js";
import authService from "../src/services/auth.service.js";
import teacherService from "../src/services/teacher.service.js";

describe("Parent Login & Default Password Security", () => {
  let academyId;
  let ownerToken;
  let classId;
  let parentId;
  const parentPhone = "0300-7778888";
  const parentPassword = "ParentSec99!";

  before(async () => {
    await resetDatabase();

    const [acadRes] = await pool.query(
      "INSERT INTO academies (name, slug) VALUES ('Security Test Academy', 'security-test-acad')"
    );
    academyId = acadRes.insertId;

    const ownerHash = await bcrypt.hash("OwnerSec99!", 10);
    const [ownerRes] = await pool.query(
      "INSERT INTO users (academy_id, name, email, phone, password_hash, role, is_active) VALUES (?, 'Owner Sec', 'owner@sec.test', '0300-1000001', ?, 'owner', TRUE)",
      [academyId, ownerHash]
    );
    ownerToken = createTestToken({
      id: ownerRes.insertId,
      academyId,
      role: "owner",
      email: "owner@sec.test",
    });

    const [classRes] = await pool.query(
      "INSERT INTO classes (academy_id, name, monthly_fee, capacity) VALUES (?, 'Class 8', 3500, 30)",
      [academyId]
    );
    classId = classRes.insertId;

    const parentHash = await bcrypt.hash(parentPassword, 10);
    const [parentRes] = await pool.query(
      "INSERT INTO users (academy_id, name, email, phone, password_hash, role, is_active) VALUES (?, 'Tariq Parent', 'parent@sec.test', ?, ?, 'parent', TRUE)",
      [academyId, parentPhone, parentHash]
    );
    parentId = parentRes.insertId;
  });

  after(async () => {
    await pool.end();
  });

  it("POST /api/v1/auth/parent-login rejects missing password with 422", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: parentPhone });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  it("POST /api/v1/auth/parent-login rejects empty password with 422", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: parentPhone, password: "" });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  it("POST /api/v1/auth/parent-login rejects invalid password with 401 and increments failed_login_count", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: parentPhone, password: "WrongPassword1!" });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);

    const [user] = await query(
      "SELECT failed_login_count FROM users WHERE id = :parentId",
      { parentId }
    );
    assert.ok(user.failed_login_count >= 1);
  });

  it("POST /api/v1/auth/parent-login rejects Demo@1234 when not the parent's password", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: parentPhone, password: "Demo@1234" });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it("authService.parentLogin throws 401 when called directly without password", async () => {
    await assert.rejects(
      () => authService.parentLogin(parentPhone),
      (err) => err.statusCode === 401
    );
    await assert.rejects(
      () => authService.parentLogin(parentPhone, ""),
      (err) => err.statusCode === 401
    );
  });

  it("POST /api/v1/auth/parent-login succeeds with valid phone and password", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: parentPhone, password: parentPassword });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, "parent");
    assert.ok(res.body.data.accessToken);
  });

  it("POST /api/v1/students creates parent with must_change_password=1 and rejects Demo@1234", async () => {
    const newParentPhone = "0301-8889999";
    const createRes = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Ayesha Khan",
        fatherName: "Imran Khan",
        classId,
        parentPhone: newParentPhone,
        gender: "female",
      });

    assert.equal(createRes.status, 201);
    const parentTempPassword = createRes.body.data?.parentTemporaryPassword;
    assert.ok(typeof parentTempPassword === "string" && parentTempPassword.length >= 12);
    assert.notEqual(parentTempPassword, "Demo@1234");

    const cleanNewPhone = newParentPhone.replace(/[^0-9]/g, "");
    const [parentRow] = await query(
      "SELECT must_change_password FROM users WHERE (phone = :phone OR REPLACE(REPLACE(phone, '-', ''), ' ', '') = :cleanPhone) AND role = 'parent' LIMIT 1",
      { phone: newParentPhone, cleanPhone: cleanNewPhone }
    );
    assert.equal(Boolean(parentRow?.must_change_password), true);

    const loginRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: newParentPhone, password: "Demo@1234" });

    assert.equal(loginRes.status, 401);
    assert.equal(loginRes.body.success, false);

    // Generated temporary password works and flags mustChangePassword=true
    const tempLoginRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: newParentPhone, password: parentTempPassword });
    assert.equal(tempLoginRes.status, 200);
    assert.equal(tempLoginRes.body.data.user.mustChangePassword, true);
  });

  it("invited staff/teacher gets strong temporary password and is blocked until password change", async () => {
    const inviteEmail = "invited.staff@sec.test";
    const inviteRes = await request(app)
      .post("/api/v1/settings/team/invite")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Invited Staff",
        email: inviteEmail,
        phone: "0303-1122334",
        role: "staff",
      });

    assert.equal(inviteRes.status, 201);
    const tempPassword = inviteRes.body.data.temporaryPassword;
    assert.ok(typeof tempPassword === "string" && tempPassword.length >= 12);
    assert.ok(!/^Staff@\d{4}$/.test(tempPassword));

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: inviteEmail, password: tempPassword });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.mustChangePassword, true);

    const tempToken = loginRes.body.data.accessToken;

    const blockedRes = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${tempToken}`);
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.code, "MUST_CHANGE_PASSWORD");

    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${tempToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.mustChangePassword, true);

    const changeRes = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${tempToken}`)
      .send({
        currentPassword: tempPassword,
        newPassword: "StaffUpdatedPass123",
      });
    assert.equal(changeRes.status, 200);
    assert.equal(changeRes.body.data.mustChangePassword, false);

    const allowedRes = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${changeRes.body.data.accessToken}`);
    assert.equal(allowedRes.status, 200);
  });

  it("parent account with must_change_password=1 is blocked on /parent/children until password change", async () => {
    const tempParentPhone = "0304-6677889";
    const tempParentPass = "ParentTemp99!";
    const hash = await bcrypt.hash(tempParentPass, 10);
    await pool.query(
      "INSERT INTO users (academy_id, name, email, phone, password_hash, role, is_active, must_change_password) VALUES (?, 'Temp Parent', 'tempparent@sec.test', ?, ?, 'parent', TRUE, TRUE)",
      [academyId, tempParentPhone, hash]
    );

    const loginRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: tempParentPhone, password: tempParentPass });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.mustChangePassword, true);

    const tempToken = loginRes.body.data.accessToken;

    const blockedParent = await request(app)
      .get("/api/v1/parent/children")
      .set("Authorization", `Bearer ${tempToken}`);
    assert.equal(blockedParent.status, 403);
    assert.equal(blockedParent.body.code, "MUST_CHANGE_PASSWORD");

    const changeRes = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${tempToken}`)
      .send({
        currentPassword: tempParentPass,
        newPassword: "ParentNewPass123",
      });
    assert.equal(changeRes.status, 200);
    assert.equal(changeRes.body.data.mustChangePassword, false);

    const allowedParent = await request(app)
      .get("/api/v1/parent/children")
      .set("Authorization", `Bearer ${changeRes.body.data.accessToken}`);
    assert.equal(allowedParent.status, 200);
  });

  it("POST /api/v1/teachers rejects createAccount without password (no Teacher@1234 default)", async () => {
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Teacher NoPass",
        phone: "0302-5554444",
        email: "nopass@sec.test",
        createAccount: true,
      });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);

    await assert.rejects(
      () =>
        teacherService.createTeacher(academyId, {
          name: "Teacher Direct",
          phone: "0302-5554445",
          email: "direct@sec.test",
          createAccount: true,
        }),
      (err) => err.statusCode === 400
    );
  });

  it("POST /api/v1/teachers with useTemporaryPassword returns one-time password and forces password change", async () => {
    const createRes = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Teacher Temp",
        phone: "0302-5559999",
        email: "tempteacher@sec.test",
        createAccount: true,
        useTemporaryPassword: true,
      });

    assert.equal(createRes.status, 201);
    const tempPass = createRes.body.data.temporaryPassword;
    assert.ok(tempPass && tempPass.length >= 12);

    // Subsequent GET does not leak temporaryPassword
    const getRes = await request(app)
      .get(`/api/v1/teachers/${createRes.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.temporaryPassword, undefined);

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "tempteacher@sec.test", password: tempPass });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.mustChangePassword, true);

    const blockedClasses = await request(app)
      .get("/api/v1/classes")
      .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
    assert.equal(blockedClasses.status, 403);
    assert.equal(blockedClasses.body.code, "MUST_CHANGE_PASSWORD");
  });
});
