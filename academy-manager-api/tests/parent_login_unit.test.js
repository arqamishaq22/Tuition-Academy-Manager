import "./test-env.js";
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import { pool } from "../src/config/db.js";
import authService from "../src/services/auth.service.js";
import { createTestToken } from "./setup.js";

describe("Parent Login & Default Password Enforcement (Unit Tests)", () => {
  after(async () => {
    await pool.end();
  });

  it("POST /api/v1/auth/parent-login rejects missing password with 422", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: "0300-1110001" });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  it("POST /api/v1/auth/parent-login rejects empty password with 422", async () => {
    const res = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: "0300-1110001", password: "" });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  it("authService.parentLogin rejects missing or empty password with 401", async () => {
    await assert.rejects(
      () => authService.parentLogin("0300-1110001"),
      (err) => err.statusCode === 401
    );
    await assert.rejects(
      () => authService.parentLogin("0300-1110001", ""),
      (err) => err.statusCode === 401
    );
  });

  it("POST /api/v1/auth/parent-login rejects wrong password (and Demo@1234) with 401", async (t) => {
    const realHash = await bcrypt.hash("RealParentPass99!", 4);
    t.mock.method(pool, "query", async (sql) => {
      if (sql.includes("FROM users u")) {
        return [
          [
            {
              id: 501,
              academy_id: 1,
              name: "Parent Unit",
              email: "parent@unit.test",
              phone: "0300-1110001",
              password_hash: realHash,
              role: "parent",
              is_active: 1,
              academy_active: 1,
              failed_login_count: 0,
              locked_until: null,
              academy_name: "Unit Academy",
              academy_slug: "unit-academy",
            },
          ],
        ];
      }
      return [{ affectedRows: 1 }];
    });

    const wrongRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: "0300-1110001", password: "WrongPassword1!" });
    assert.equal(wrongRes.status, 401);
    assert.equal(wrongRes.body.success, false);

    const demoRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: "0300-1110001", password: "Demo@1234" });
    assert.equal(demoRes.status, 401);
    assert.equal(demoRes.body.success, false);
  });

  it("POST /api/v1/auth/parent-login succeeds with valid phone and matching password", async (t) => {
    const realHash = await bcrypt.hash("RealParentPass99!", 4);
    t.mock.method(pool, "query", async (sql) => {
      if (sql.includes("FROM users u")) {
        return [
          [
            {
              id: 501,
              academy_id: 1,
              name: "Parent Unit",
              email: "parent@unit.test",
              phone: "0300-1110001",
              password_hash: realHash,
              role: "parent",
              is_active: 1,
              academy_active: 1,
              failed_login_count: 0,
              locked_until: null,
              academy_name: "Unit Academy",
              academy_slug: "unit-academy",
            },
          ],
        ];
      }
      return [{ affectedRows: 1 }];
    });

    const okRes = await request(app)
      .post("/api/v1/auth/parent-login")
      .send({ phone: "0300-1110001", password: "RealParentPass99!" });

    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.data.user.role, "parent");
    assert.ok(okRes.body.data.accessToken);
  });

  it("POST /api/v1/teachers rejects createAccount without password (no Teacher@1234 default)", async () => {
    const ownerToken = createTestToken({ id: 1, academyId: 1, role: "owner" });
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Teacher NoPass",
        phone: "0302-5554444",
        email: "nopass@unit.test",
        createAccount: true,
      });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });
});
