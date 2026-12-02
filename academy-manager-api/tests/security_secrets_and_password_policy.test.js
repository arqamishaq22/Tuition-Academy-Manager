import "./test-env.js";
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import { pool } from "../src/config/db.js";
import logger from "../src/utils/logger.js";
import settingService from "../src/services/setting.service.js";
import { createTestToken } from "./setup.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, "..");

describe("Task A & Task B Security Policies (Unit Tests)", () => {
  after(async () => {
    await pool.end();
  });

  describe("Task A: Strict JWT Secrets & Rate Limiting", () => {
    it("refuses startup when JWT_ACCESS_SECRET or JWT_REFRESH_SECRET is empty or under 32 chars", () => {
      for (const badEnv of [
        { JWT_ACCESS_SECRET: "", JWT_REFRESH_SECRET: "" },
        {
          JWT_ACCESS_SECRET: "short_access_secret_under_32",
          JWT_REFRESH_SECRET: "valid_refresh_secret_that_is_at_least_32_characters",
        },
        {
          JWT_ACCESS_SECRET: "valid_access_secret_that_is_at_least_32_characters",
          JWT_REFRESH_SECRET: "short_refresh_secret_under_32",
        },
      ]) {
        const result = spawnSync(
          process.execPath,
          ["--input-type=module", "-e", "import './src/config/env.js';"],
          {
            cwd: apiRoot,
            env: {
              ...process.env,
              NODE_ENV: "production",
              ...badEnv,
            },
            encoding: "utf8",
          }
        );

        assert.notEqual(
          result.status,
          0,
          "Server env config must exit non-zero when JWT secrets are missing or < 32 chars"
        );
      }
    });

    it("starts cleanly when JWT secrets are >= 32 characters", () => {
      const result = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", "import './src/config/env.js';"],
        {
          cwd: apiRoot,
          env: {
            ...process.env,
            NODE_ENV: "test",
            JWT_ACCESS_SECRET: "a".repeat(32),
            JWT_REFRESH_SECRET: "b".repeat(32),
          },
          encoding: "utf8",
        }
      );

      assert.equal(result.status, 0, result.stderr || result.stdout);
    });

    it(".env.example uses placeholder JWT secrets only", () => {
      const exampleContent = fs.readFileSync(path.join(apiRoot, ".env.example"), "utf8");
      assert.match(exampleContent, /JWT_ACCESS_SECRET=replace_with_/);
      assert.match(exampleContent, /JWT_REFRESH_SECRET=replace_with_/);
      assert.ok(!exampleContent.includes("default_dev_access_secret"));
      assert.ok(!exampleContent.includes("default_dev_refresh_secret"));
    });

    it("raises global rate limit for dashboard traffic while keeping strict limit on /auth/login", async () => {
      const healthRes = await request(app).get("/api/v1/health");
      const globalLimit = Number(healthRes.headers["ratelimit-limit"]);
      assert.ok(globalLimit >= 1000, `Expected global ratelimit-limit >= 1000, got ${globalLimit}`);

      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "notanemail", password: "" });
      const authLimit = Number(loginRes.headers["ratelimit-limit"]);
      assert.equal(authLimit, 10, `Expected strict auth ratelimit-limit of 10, got ${authLimit}`);
    });
  });

  describe("Task B: Strong Temp Passwords, Zero Logging & must_change_password Enforcement", () => {
    it("inviteTeamMember generates >= 12 char random password, sets must_change_password=TRUE, and never logs it", async (t) => {
      const capturedSql = [];
      const capturedLogs = [];

      const mockConn = {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        query: async (sql, params) => {
          capturedSql.push({ sql, params });
          if (sql.includes("SELECT id FROM users")) {
            return [[]];
          }
          if (sql.includes("INSERT INTO users")) {
            return [{ insertId: 77 }];
          }
          if (sql.includes("INSERT INTO teachers")) {
            return [{ insertId: 12 }];
          }
          return [{ affectedRows: 1 }];
        },
      };

      t.mock.method(pool, "getConnection", async () => mockConn);
      for (const method of ["info", "warn", "error", "debug", "success"]) {
        t.mock.method(logger, method, (msg, ...args) => {
          capturedLogs.push([msg, ...args].map((x) => JSON.stringify(x)).join(" "));
        });
      }

      const result = await settingService.inviteTeamMember(
        1,
        {
          name: "New Teacher",
          email: "new.teacher@example.com",
          phone: "03001234567",
          role: "teacher",
          subject: "Physics",
        },
        1
      );

      const tempPass = result.temporaryPassword;
      assert.ok(typeof tempPass === "string" && tempPass.length >= 12);
      assert.ok(!/^Staff@\d{4}$/.test(tempPass));
      assert.match(tempPass, /[A-Za-z]/);
      assert.match(tempPass, /\d/);
      assert.equal(result.user.mustChangePassword, true);

      const userInsert = capturedSql.find((entry) => entry.sql.includes("INSERT INTO users"));
      assert.ok(userInsert.sql.includes("must_change_password"));
      assert.ok(!capturedLogs.join("\n").includes(tempPass), "Logger must never contain tempPassword");

      const activityInsert = capturedSql.find((entry) =>
        entry.sql.includes("INSERT INTO activity_logs")
      );
      assert.ok(
        !String(activityInsert.params.meta).includes(tempPass),
        "activity_logs meta must never contain tempPassword"
      );
    });

    it("blocks non-exempt routes with 403 MUST_CHANGE_PASSWORD and allows /auth/me, /auth/change-password, /auth/logout", async (t) => {
      let mustChangeFlag = 1;
      let currentHash = await bcrypt.hash("TempStrong123!", 4);

      t.mock.method(pool, "query", async (sql, params) => {
        if (sql.includes("SELECT must_change_password FROM users")) {
          return [[{ must_change_password: mustChangeFlag }]];
        }
        if (sql.includes("u.must_change_password") && sql.includes("FROM users u")) {
          return [
            [
              {
                id: 88,
                academy_id: 1,
                name: "Invited Staff",
                email: "staff@example.com",
                phone: "03001112233",
                role: "staff",
                must_change_password: mustChangeFlag,
                avatar_url: null,
                last_login_at: null,
                created_at: new Date().toISOString(),
                academy_name: "Test Academy",
                academy_slug: "test-academy",
                academy_city: "Lahore",
                academy_phone: "03000000000",
                academy_email: "admin@example.com",
                academy_logo_url: null,
                academy_plan: "free_pilot",
                academy_fee_due_day: 10,
                academy_late_fee_enabled: 1,
                academy_late_fee_amount: 200,
              },
            ],
          ];
        }
        if (sql.includes("SELECT id, academy_id, role, password_hash FROM users")) {
          return [[{ id: 88, academy_id: 1, role: "staff", password_hash: currentHash }]];
        }
        if (sql.includes("UPDATE users SET password_hash")) {
          mustChangeFlag = 0;
          currentHash = params.newHash;
          return [{ affectedRows: 1 }];
        }
        if (sql.includes("FROM students")) {
          return [[]];
        }
        if (sql.includes("COUNT")) {
          return [[{ total: 0 }]];
        }
        return [{ affectedRows: 1 }];
      });

      const tempToken = createTestToken({
        id: 88,
        academyId: 1,
        role: "staff",
        mustChangePassword: true,
      });

      // Blocked routes
      const studentsBlocked = await request(app)
        .get("/api/v1/students")
        .set("Authorization", `Bearer ${tempToken}`);
      assert.equal(studentsBlocked.status, 403);
      assert.equal(studentsBlocked.body.code, "MUST_CHANGE_PASSWORD");

      const dashboardBlocked = await request(app)
        .get("/api/v1/dashboard/overview")
        .set("Authorization", `Bearer ${tempToken}`);
      assert.equal(dashboardBlocked.status, 403);
      assert.equal(dashboardBlocked.body.code, "MUST_CHANGE_PASSWORD");

      // Parent blocked on /parent/children too
      const parentTempToken = createTestToken({
        id: 88,
        academyId: 1,
        role: "parent",
        mustChangePassword: true,
      });
      const parentBlocked = await request(app)
        .get("/api/v1/parent/children")
        .set("Authorization", `Bearer ${parentTempToken}`);
      assert.equal(parentBlocked.status, 403);
      assert.equal(parentBlocked.body.code, "MUST_CHANGE_PASSWORD");

      // Exempt routes: /auth/me, /auth/logout, /auth/change-password
      const meRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${tempToken}`);
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.data.user.mustChangePassword, true);

      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${tempToken}`);
      assert.equal(logoutRes.status, 200);

      const changeRes = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${tempToken}`)
        .send({
          currentPassword: "TempStrong123!",
          newPassword: "MyNewPassword123",
        });
      assert.equal(changeRes.status, 200);
      assert.equal(changeRes.body.data.mustChangePassword, false);
      assert.ok(changeRes.body.data.accessToken);

      // Subsequent request with new token (and even old token) is unblocked
      const meAfter = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${changeRes.body.data.accessToken}`);
      assert.equal(meAfter.status, 200);
      assert.equal(meAfter.body.data.user.mustChangePassword, false);

      const studentsAllowed = await request(app)
        .get("/api/v1/students")
        .set("Authorization", `Bearer ${changeRes.body.data.accessToken}`);
      assert.equal(studentsAllowed.status, 200);
    });
  });
});
