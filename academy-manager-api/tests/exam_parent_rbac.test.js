import "./test-env.js";
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";

import app from "../src/app.js";
import env from "../src/config/env.js";
import { pool } from "../src/config/db.js";

function createParentToken() {
  return jwt.sign(
    {
      sub: 999,
      userId: 999,
      academyId: 1,
      role: "parent",
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
}

describe("Exam Routes - Parent RBAC Enforcement", () => {
  after(async () => {
    await pool.end();
  });

  it("returns 403 Forbidden when a parent requests /student/:studentId/results, /:id/results, or /:id/report-card/:studentId", async () => {
    const parentToken = createParentToken();

    const forbiddenRoutes = [
      "/api/v1/exams/student/2/results",
      "/api/v1/exams/1/results",
      "/api/v1/exams/1/report-card/2",
      "/api/v1/results/student/2/results",
      "/api/v1/results/1/results",
      "/api/v1/results/1/report-card/2",
    ];

    for (const route of forbiddenRoutes) {
      const res = await request(app)
        .get(route)
        .set("Authorization", `Bearer ${parentToken}`);

      assert.equal(
        res.status,
        403,
        `Expected 403 Forbidden for parent GET ${route}, got ${res.status}`
      );
      assert.equal(res.body.success, false);
    }
  });
});
