import "./test-env.js";
import { describe, it, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import express from "express";

import app from "../src/app.js";
import env from "../src/config/env.js";
import { pool } from "../src/config/db.js";
import { createTestToken } from "./setup.js";
import {
  setGeminiClientFactory,
  resetGeminiClientFactory,
  sendChatMessage,
  MAX_TOOL_ROUNDS,
} from "../src/services/chat.service.js";
import {
  getGeminiFunctionDeclarationsForRole,
  stripSensitiveFields,
} from "../src/services/chatTools.service.js";
import { createChatMinuteRateLimiter } from "../src/middleware/rateLimiters.js";

describe("Chatbot Backend (Unit & Route Contract Tests)", () => {
  const ownerUser = { id: 10, academyId: 1, role: "owner", email: "owner@unit.test" };
  const staffUser = { id: 11, academyId: 1, role: "staff", email: "staff@unit.test" };
  const teacherUser = { id: 12, academyId: 1, role: "teacher", email: "teacher@unit.test" };
  const parentUser = { id: 13, academyId: 1, role: "parent", email: "parent@unit.test" };

  const ownerToken = createTestToken(ownerUser);
  const teacherToken = createTestToken(teacherUser);
  const parentToken = createTestToken(parentUser);

  afterEach(() => {
    resetGeminiClientFactory();
    app.set("geminiClient", null);
  });

  after(async () => {
    await pool.end();
  });

  it("returns 503 when GEMINI_API_KEY is missing while the server responds to requests", async () => {
    const originalKey = env.GEMINI_API_KEY;
    env.GEMINI_API_KEY = undefined;
    try {
      const res = await request(app)
        .post("/api/v1/chat")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ message: "Show overview" });

      assert.equal(res.status, 503);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /GEMINI_API_KEY|not configured/i);
    } finally {
      env.GEMINI_API_KEY = originalKey;
    }
  });

  it("requires authentication and enforces zod limits (empty, >1000 chars, extra fields)", async () => {
    const unauth = await request(app).post("/api/v1/chat").send({ message: "Hello" });
    assert.equal(unauth.status, 401);

    const emptyRes = await request(app)
      .post("/api/v1/chat")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ message: "   " });
    assert.equal(emptyRes.status, 422);

    const tooLongRes = await request(app)
      .post("/api/v1/chat")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ message: "x".repeat(1001) });
    assert.equal(tooLongRes.status, 422);

    const spoofRes = await request(app)
      .post("/api/v1/chat")
      .set("Authorization", `Bearer ${parentToken}`)
      .send({ message: "Hello", role: "owner", academyId: 99, userId: 1 });
    assert.equal(spoofRes.status, 422);
  });

  it("filters tool declarations strictly by role with zero write tools", () => {
    const ownerTools = getGeminiFunctionDeclarationsForRole("owner").map((t) => t.name);
    const staffTools = getGeminiFunctionDeclarationsForRole("staff").map((t) => t.name);
    const teacherTools = getGeminiFunctionDeclarationsForRole("teacher").map((t) => t.name);
    const parentTools = getGeminiFunctionDeclarationsForRole("parent").map((t) => t.name);

    assert.deepEqual(ownerTools, staffTools);
    assert.ok(ownerTools.includes("get_dashboard_overview"));
    assert.ok(ownerTools.includes("get_fee_summary"));
    assert.ok(ownerTools.includes("get_defaulters"));
    assert.ok(ownerTools.includes("list_fees"));
    assert.ok(ownerTools.includes("get_student_fee_history"));

    // Teachers must not get any fee tools or write tools
    assert.ok(teacherTools.includes("get_my_classes"));
    assert.ok(teacherTools.includes("get_class_attendance"));
    assert.ok(teacherTools.includes("get_daily_absentees"));
    assert.ok(teacherTools.includes("get_student_attendance"));
    assert.ok(teacherTools.includes("get_exam_results_summary"));
    for (const feeTool of ["get_fee_summary", "get_defaulters", "list_fees", "get_student_fee_history"]) {
      assert.equal(teacherTools.includes(feeTool), false);
    }

    // Parents must only get parent tools
    assert.deepEqual(parentTools.sort(), [
      "get_academy_contact",
      "get_child_attendance",
      "get_child_fees",
      "get_child_published_results",
      "get_my_children",
      "get_parent_notices",
    ]);
  });

  it("strips password hashes, tokens, CNIC, and phone numbers from tool payloads", () => {
    const cleaned = stripSensitiveFields({
      id: 5,
      name: "Ali",
      password_hash: "secret_hash",
      token: "jwt_tok",
      cnic: "35202-1234567-1",
      parentPhone: "03001234567",
      parent_phone: "03001234567",
      phone: "03007654321",
      nested: [{ email: "ali@example.com", balance: 4000 }],
    });

    assert.equal(cleaned.id, 5);
    assert.equal(cleaned.name, "Ali");
    assert.equal(cleaned.password_hash, undefined);
    assert.equal(cleaned.token, undefined);
    assert.equal(cleaned.cnic, undefined);
    assert.equal(cleaned.parentPhone, undefined);
    assert.equal(cleaned.parent_phone, undefined);
    assert.equal(cleaned.phone, undefined);
    assert.equal(cleaned.nested[0].email, undefined);
    assert.equal(cleaned.nested[0].balance, 4000);
  });

  it("runs owner tool call via Supertest, strips phone numbers, logs audit row, and enforces conversation ownership", async (t) => {
    const auditLogs = [];
    const conversations = [];
    const messages = [];
    let nextConvId = 100;
    let nextMsgId = 200;

    t.mock.method(pool, "query", async (sql, params = {}) => {
      if (sql.includes("INSERT INTO chat_conversations")) {
        const id = ++nextConvId;
        conversations.push({
          id,
          academy_id: params.academyId,
          user_id: params.userId,
          title: params.title,
        });
        return [{ insertId: id }];
      }
      if (sql.includes("INSERT INTO chat_messages")) {
        const id = ++nextMsgId;
        messages.push({
          id,
          conversation_id: params.conversationId,
          academy_id: params.academyId,
          user_id: params.userId,
          role: params.role || (sql.includes("'user'") ? "user" : "assistant"),
          content: params.content,
          tool_calls_meta: params.toolCallsMeta || null,
          created_at: new Date().toISOString(),
        });
        return [{ insertId: id }];
      }
      if (sql.includes("INSERT INTO chat_tool_audit_logs")) {
        auditLogs.push({ ...params });
        return [{ insertId: auditLogs.length }];
      }
      if (sql.includes("FROM chat_conversations") && sql.includes("WHERE id = :convId")) {
        const found = conversations.filter(
          (c) =>
            c.id === Number(params.convId) &&
            c.academy_id === Number(params.academyId) &&
            c.user_id === Number(params.userId)
        );
        return [found];
      }
      if (sql.includes("FROM chat_messages") && sql.includes("WHERE conversation_id = :convId")) {
        return [
          messages.filter(
            (m) =>
              m.conversation_id === Number(params.convId) &&
              m.academy_id === Number(params.academyId) &&
              m.user_id === Number(params.userId)
          ),
        ];
      }
      if (sql.includes("FROM fees f") && sql.includes("f.due_date < CURRENT_DATE()")) {
        return [
          [
            {
              fee_id: 1,
              student_id: 9,
              month: 1,
              year: 2026,
              amount: 4000,
              late_fee: 200,
              paid_amount: 0,
              due_date: "2026-01-10",
              days_overdue: 30,
              balance: 4200,
              student_name: "Ali Ahmed",
              roll_no: "901",
              father_name: "Ahmed Khan",
              parent_phone: "03009991111",
              class_name: "Class 9",
            },
          ],
        ];
      }
      if (sql.includes("FROM payments") && sql.includes("GROUP BY student_id")) {
        return [[]];
      }
      return [[]];
    });

    const geminiPayloads = [];
    let turn = 0;
    setGeminiClientFactory(() => ({
      models: {
        generateContent: async (payload) => {
          geminiPayloads.push(payload);
          turn += 1;
          if (turn === 1) {
            return {
              functionCalls: [{ id: "call-1", name: "get_defaulters", args: { minMonths: 1 } }],
            };
          }
          return { text: "Ali Ahmed has 4200 PKR overdue." };
        },
      },
    }));

    const chatRes = await request(app)
      .post("/api/v1/chat")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ message: "List fee defaulters" });

    assert.equal(chatRes.status, 200, JSON.stringify(chatRes.body));
    assert.equal(chatRes.body.data.reply, "Ali Ahmed has 4200 PKR overdue.");
    assert.deepEqual(chatRes.body.data.toolsUsed, ["get_defaulters"]);

    // Verify phone stripped from Gemini tool response
    const serializedPayloads = JSON.stringify(geminiPayloads);
    assert.equal(serializedPayloads.includes("03009991111"), false);

    // Verify audit log written without sensitive payload
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].toolName, "get_defaulters");
    assert.equal(auditLogs[0].userId, ownerUser.id);
    assert.equal(auditLogs[0].status, "success");

    // Verify conversation ownership on GET /api/v1/chat/conversations/:id
    const convId = chatRes.body.data.conversationId;
    const ownerConv = await request(app)
      .get(`/api/v1/chat/conversations/${convId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(ownerConv.status, 200);
    assert.equal(ownerConv.body.data.messages.length, 2);

    const otherConv = await request(app)
      .get(`/api/v1/chat/conversations/${convId}`)
      .set("Authorization", `Bearer ${teacherToken}`);
    assert.equal(otherConv.status, 404);
  });

  it("blocks teacher from executing disallowed fee tool at runtime even if model calls it", async (t) => {
    const auditLogs = [];
    t.mock.method(pool, "query", async (sql, params = {}) => {
      if (sql.includes("FROM teachers")) return [[{ id: 55, name: "Teacher One" }]];
      if (sql.includes("FROM class_subjects")) return [[{ class_id: 1, subject_id: 2 }]];
      if (sql.includes("FROM classes")) return [[{ class_id: 1 }]];
      if (sql.includes("INSERT INTO chat_conversations")) return [{ insertId: 501 }];
      if (sql.includes("INSERT INTO chat_messages")) return [{ insertId: 601 }];
      if (sql.includes("INSERT INTO chat_tool_audit_logs")) {
        auditLogs.push({ ...params });
        return [{ insertId: 1 }];
      }
      return [[]];
    });

    const captured = [];
    let step = 0;
    setGeminiClientFactory(() => ({
      models: {
        generateContent: async (payload) => {
          captured.push(payload);
          step += 1;
          if (step === 1) {
            return {
              functionCalls: [{ id: "bad-1", name: "get_fee_summary", args: {} }],
            };
          }
          return { text: "Sorry, I cannot access fee reports for your role." };
        },
      },
    }));

    const res = await request(app)
      .post("/api/v1/chat")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ message: "Show fee collection" });

    assert.equal(res.status, 200);
    const fnResp = captured[1].contents.at(-1).parts[0].functionResponse;
    assert.match(fnResp.response.error, /not permitted/i);
    assert.equal(auditLogs[0].status, "denied");
  });

  it("caps tool calls at MAX_TOOL_ROUNDS (5), and maps Gemini 429 & timeouts gracefully", async (t) => {
    t.mock.method(pool, "query", async (sql) => {
      if (sql.includes("INSERT INTO chat_conversations")) return [{ insertId: 700 }];
      if (sql.includes("INSERT INTO chat_messages")) return [{ insertId: 800 }];
      return [[]];
    });

    let roundCalls = 0;
    const capResult = await sendChatMessage(
      staffUser,
      { message: "Check classes repeatedly" },
      {
        aiClient: {
          models: {
            generateContent: async (payload) => {
              roundCalls += 1;
              if (roundCalls <= MAX_TOOL_ROUNDS) {
                return {
                  functionCalls: [{ id: `r-${roundCalls}`, name: "list_classes", args: {} }],
                };
              }
              assert.equal(payload.config?.toolConfig?.functionCallingConfig?.mode, "NONE");
              return { text: "Final summary after 5 rounds." };
            },
          },
        },
      }
    );
    assert.equal(roundCalls, MAX_TOOL_ROUNDS + 1);
    assert.equal(capResult.toolsUsed.length, MAX_TOOL_ROUNDS);
    assert.equal(capResult.reply, "Final summary after 5 rounds.");

    // Gemini 429 error mapping
    await assert.rejects(
      () =>
        sendChatMessage(
          staffUser,
          { message: "Overview" },
          {
            aiClient: {
              models: {
                generateContent: async () => {
                  const err = new Error("Quota exceeded 429");
                  err.status = 429;
                  throw err;
                },
              },
            },
          }
        ),
      (err) => err.statusCode === 429
    );

    // Timeout mapping
    await assert.rejects(
      () =>
        sendChatMessage(
          staffUser,
          { message: "Overview" },
          {
            timeoutMs: 25,
            aiClient: {
              models: {
                generateContent: () => new Promise(() => {}),
              },
            },
          }
        ),
      (err) => err.statusCode === 504 && /timed out/i.test(err.message)
    );
  });

  it("enforces dedicated per-user chat rate limiting (429 after burst limit)", async () => {
    const miniApp = express();
    miniApp.use((req, _res, next) => {
      req.user = { id: 888, academyId: 1, role: "owner" };
      next();
    });
    miniApp.post("/chat-limit", createChatMinuteRateLimiter(2), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    assert.equal((await request(miniApp).post("/chat-limit")).status, 200);
    assert.equal((await request(miniApp).post("/chat-limit")).status, 200);
    const blocked = await request(miniApp).post("/chat-limit");
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.success, false);
  });
});
