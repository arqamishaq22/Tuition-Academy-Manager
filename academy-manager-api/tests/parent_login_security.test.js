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

  it("POST /api/v1/students does not assign Demo@1234 default password to created parent", async () => {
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

    const loginRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: newParentPhone, password: "Demo@1234" });

    assert.equal(loginRes.status, 401);
    assert.equal(loginRes.body.success, false);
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
});
