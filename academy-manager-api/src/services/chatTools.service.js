import { z } from "zod";
import { query } from "../config/db.js";
import dashboardService from "./dashboard.service.js";
import feeService from "./fee.service.js";
import studentService from "./student.service.js";
import classService from "./class.service.js";
import attendanceService from "./attendance.service.js";
import examService from "./exam.service.js";
import parentService from "./parent.service.js";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const SENSITIVE_KEY_PATTERN =
  /^(password|password_hash|passwordhash|token|refresh_token|access_token|reset_password_token_hash|secret|cnic|father_cnic|guardian_cnic|parent_?phone|student_?phone|phone|mobile|email|address)$/i;

/**
 * Recursively strips sensitive PII / credential keys from tool payloads before
 * they are returned to the LLM context.
 */
export function stripSensitiveFields(value, { allowContactKeys = false } = {}) {
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFields(item, { allowContactKeys }));
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        if (allowContactKeys && /^(phone|email|address)$/i.test(key)) {
          cleaned[key] = val;
        }
        continue;
      }
      cleaned[key] = stripSensitiveFields(val, { allowContactKeys });
    }
    return cleaned;
  }
  return value;
}

const emptyObjectSchema = z.object({}).strict();
const emptyJsonSchema = {
  type: "object",
  properties: {},
  additionalProperties: false,
};

function sanitizeStudentSummary(student, role) {
  const base = {
    id: student.id,
    rollNo: student.rollNo ?? student.roll_no ?? null,
    name: student.name,
    fatherName: student.fatherName ?? student.father_name ?? null,
    classId: student.classId ?? student.class_id ?? null,
    className: student.className ?? student.class_name ?? null,
    classSection: student.classSection ?? student.class_section ?? null,
    status: student.status,
    attendanceRate: Number(student.attendanceRate ?? student.attendance_percentage ?? 0),
  };
  if (role === "owner" || role === "staff") {
    base.feeStatus = student.feeStatus ?? student.current_month_fee_status ?? null;
  }
  return base;
}

function sanitizeClassSummary(cls) {
  return {
    id: cls.id,
    name: cls.name,
    section: cls.section ?? null,
    timingStart: cls.timing_start ?? cls.timingStart ?? null,
    timingEnd: cls.timing_end ?? cls.timingEnd ?? null,
    daysOfWeek: cls.days_of_week ?? cls.daysOfWeek ?? null,
    teacherName: cls.teacherName ?? cls.teacher_name ?? null,
    totalStudents: Number(cls.totalStudents ?? cls.student_count ?? 0),
    todayAttendancePercent: Number(cls.today_attendance_pct ?? 0),
    monthlyAttendancePercent: Number(cls.monthly_attendance_pct ?? 0),
  };
}

async function handleListClasses({ academyId, user, teacherScope }, args) {
  const result = await classService.getAllClasses(
    academyId,
    { q: args.q, limit: args.limit ?? 25, offset: 0 },
    user,
    teacherScope
  );
  return {
    total: result.total,
    classes: (result.classes || []).slice(0, 25).map(sanitizeClassSummary),
  };
}

/**
 * Shared read-only tool registry.
 * Permissions are strictly enforced via allowedRoles + underlying service scoping.
 */
const TOOL_DEFINITIONS = [
  // =========================================================================
  // OWNER & STAFF TOOLS
  // =========================================================================
  {
    name: "get_dashboard_overview",
    description:
      "Get the academy dashboard summary: active student count, today's attendance percentage, classes marked/not marked, and current month fee collection totals.",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: emptyJsonSchema,
    zodSchema: emptyObjectSchema,
    handler: async ({ academyId, user, teacherScope }) => {
      const overview = await dashboardService.getOverview(academyId, user, teacherScope);
      return {
        students: overview.students,
        attendance: overview.attendance,
        fees: overview.fees,
      };
    },
  },
  {
    name: "get_fee_summary",
    description:
      "Get monthly fee collection summary (expected, collected, pending, overdue, collection percentage, and invoice counts by status) for a given month and year.",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        month: { type: "integer", description: "Month number (1-12). Defaults to current month." },
        year: { type: "integer", description: "Four-digit year (e.g. 2026). Defaults to current year." },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        month: z.coerce.number().int().min(1).max(12).optional(),
        year: z.coerce.number().int().min(2020).max(2100).optional(),
      })
      .strict(),
    handler: async ({ academyId }, args) => feeService.getFeeSummary(academyId, args),
  },
  {
    name: "get_defaulters",
    description:
      "Get list of students with overdue unpaid fees (fee defaulters), including total outstanding balance and overdue months count.",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        minMonths: {
          type: "integer",
          description: "Minimum number of overdue months (default 1).",
        },
        limit: {
          type: "integer",
          description: "Maximum number of defaulters to return (default 20, max 25).",
        },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        minMonths: z.coerce.number().int().min(1).max(36).optional(),
        limit: z.coerce.number().int().min(1).max(25).optional(),
      })
      .strict(),
    handler: async ({ academyId }, args) => {
      const data = await feeService.getDefaulters(academyId, {
        minMonths: args.minMonths ?? 1,
      });
      const limit = args.limit ?? 20;
      const items = (data.defaulters || []).slice(0, limit).map((d) => ({
        studentId: d.studentId,
        studentName: d.studentName,
        rollNo: d.rollNo,
        fatherName: d.fatherName,
        className: d.className,
        lastPaymentDate: d.lastPaymentDate,
        totalOutstandingBalance: d.totalOutstandingBalance,
        overdueMonthsCount: d.overdueMonthsCount,
      }));
      return {
        totalDefaulters: data.totalDefaulters ?? items.length,
        totalOutstandingAmount: data.totalOutstandingAmount ?? 0,
        defaulters: items,
      };
    },
  },
  {
    name: "list_fees",
    description:
      "List fee invoices with optional filters (month, year, status: paid/pending/partial/overdue, classId, search query q).",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        month: { type: "integer", description: "Month (1-12)." },
        year: { type: "integer", description: "Year (e.g. 2026)." },
        status: {
          type: "string",
          enum: ["paid", "pending", "partial", "overdue"],
          description: "Filter by invoice status.",
        },
        classId: { type: "integer", description: "Filter by class ID." },
        q: { type: "string", description: "Search student name or roll number." },
        limit: { type: "integer", description: "Max rows to return (1-25, default 20)." },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        month: z.coerce.number().int().min(1).max(12).optional(),
        year: z.coerce.number().int().min(2020).max(2100).optional(),
        status: z.enum(["paid", "pending", "partial", "overdue"]).optional(),
        classId: z.coerce.number().int().positive().optional(),
        q: z.string().trim().max(100).optional(),
        limit: z.coerce.number().int().min(1).max(25).optional(),
      })
      .strict(),
    handler: async ({ academyId }, args) => {
      const limit = args.limit ?? 20;
      const { fees, total } = await feeService.getFeesList(academyId, {
        month: args.month,
        year: args.year,
        status: args.status,
        classId: args.classId,
        q: args.q,
        limit,
        offset: 0,
      });
      return {
        total,
        fees: (fees || []).map((f) => ({
          id: f.id,
          studentId: f.studentId,
          studentName: f.studentName,
          rollNo: f.rollNo,
          classId: f.classId,
          className: f.className,
          classSection: f.classSection,
          month: f.month,
          monthName: f.monthName,
          year: f.year,
          amount: f.amount,
          paidAmount: f.paidAmount,
          lateFee: f.lateFee,
          balance: f.balance,
          dueDate: f.dueDate,
          status: f.status,
        })),
      };
    },
  },
  {
    name: "get_student_fee_history",
    description:
      "Get a specific student's billing ledger summary and monthly fee invoices by studentId.",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        studentId: { type: "integer", description: "The student's numeric ID." },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        studentId: z.coerce.number().int().positive(),
      })
      .strict(),
    handler: async ({ academyId }, args) => {
      const history = await feeService.getStudentFeeHistory(academyId, args.studentId);
      return {
        student: {
          id: history.student.id,
          name: history.student.name,
          rollNo: history.student.rollNo,
          fatherName: history.student.fatherName,
          classId: history.student.classId,
          className: history.student.className,
          classSection: history.student.classSection,
          monthlyFee: history.student.monthlyFee,
          discount: history.student.discount,
        },
        summary: history.summary,
        fees: (history.fees || []).slice(0, 12).map((f) => ({
          id: f.id,
          month: f.month,
          monthName: f.monthName,
          year: f.year,
          totalPayable: f.totalPayable,
          paidAmount: f.paidAmount,
          balance: f.balance,
          dueDate: f.dueDate,
          status: f.status,
        })),
      };
    },
  },
  {
    name: "list_classes",
    description: "List active classes in the academy with student counts and attendance percentages.",
    allowedRoles: ["owner", "staff"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search filter by class name or section." },
        limit: { type: "integer", description: "Max rows to return (1-25, default 25)." },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        q: z.string().trim().max(100).optional(),
        limit: z.coerce.number().int().min(1).max(25).optional(),
      })
      .strict(),
    handler: handleListClasses,
  },

  // =========================================================================
  // TEACHER-SPECIFIC CLASSES TOOL (SCOPED TO TEACHER'S ASSIGNED CLASSES)
  // =========================================================================
  {
    name: "get_my_classes",
    description:
      "List the classes assigned to the logged-in teacher, including student counts and attendance rates.",
    allowedRoles: ["teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Optional search filter by class name or section." },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        q: z.string().trim().max(100).optional(),
      })
      .strict(),
    handler: handleListClasses,
  },

  // =========================================================================
  // SHARED ACADEMIC / ATTENDANCE / EXAM TOOLS (OWNER, STAFF, SCOPED TEACHER)
  // =========================================================================
  {
    name: "search_students",
    description:
      "Search students by name, roll number, classId, or status. Teachers only see students in their assigned classes.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search by student name or roll number." },
        classId: { type: "integer", description: "Filter by class ID." },
        status: {
          type: "string",
          enum: ["active", "inactive", "left"],
          description: "Filter by enrollment status.",
        },
        limit: { type: "integer", description: "Max students to return (1-25, default 20)." },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        q: z.string().trim().max(100).optional(),
        classId: z.coerce.number().int().positive().optional(),
        status: z.enum(["active", "inactive", "left"]).optional(),
        limit: z.coerce.number().int().min(1).max(25).optional(),
      })
      .strict(),
    handler: async ({ academyId, user, teacherScope }, args) => {
      const limit = args.limit ?? 20;
      const { students, total } = await studentService.getAllStudents(
        academyId,
        {
          q: args.q,
          classId: args.classId,
          status: args.status,
          limit,
          offset: 0,
        },
        user,
        teacherScope
      );
      return {
        total,
        students: (students || []).map((s) => sanitizeStudentSummary(s, user.role)),
      };
    },
  },
  {
    name: "get_daily_absentees",
    description:
      "Get the list of absent students for a date (YYYY-MM-DD, defaults to today). Teachers only see absentees in their assigned classes.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Date in YYYY-MM-DD format. Defaults to today if omitted.",
        },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        date: z.string().regex(DATE_REGEX, "Date must be in YYYY-MM-DD format.").optional(),
      })
      .strict(),
    handler: async ({ academyId, user }, args) => {
      const rows = await attendanceService.getDailyAbsentees(academyId, args.date || null, user);
      return {
        total: rows.length,
        absentees: rows.slice(0, 40).map((r) => ({
          date: r.date,
          studentId: r.student_id,
          rollNo: r.roll_no,
          studentName: r.student_name,
          fatherName: r.father_name,
          classId: r.class_id,
          className: r.class_name,
          note: r.note || null,
        })),
      };
    },
  },
  {
    name: "get_class_attendance",
    description:
      "Get daily attendance summary and student attendance statuses for a classId on a date (YYYY-MM-DD, defaults to today). Teachers can only view their assigned classes.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        classId: { type: "integer", description: "Numeric class ID." },
        date: {
          type: "string",
          description: "Date in YYYY-MM-DD format. Defaults to today if omitted.",
        },
      },
      required: ["classId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        classId: z.coerce.number().int().positive(),
        date: z.string().regex(DATE_REGEX, "Date must be in YYYY-MM-DD format.").optional(),
      })
      .strict(),
    handler: async ({ academyId, user }, args) => {
      const result = await attendanceService.getClassAttendance(
        academyId,
        args.classId,
        args.date || null,
        user
      );
      return {
        class: result.class,
        date: result.date,
        isSunday: result.isSunday,
        summary: result.summary,
        students: (result.students || []).slice(0, 50).map((s) => ({
          id: s.id,
          rollNo: s.rollNo ?? s.roll_no,
          name: s.name,
          status: s.status || "not_marked",
          note: s.note || null,
        })),
      };
    },
  },
  {
    name: "get_student_attendance",
    description:
      "Get a student's monthly attendance counts and overall percentage by studentId. Teachers can only view students in their assigned classes.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        studentId: { type: "integer", description: "Numeric student ID." },
        month: { type: "integer", description: "Month (1-12). Defaults to current month." },
        year: { type: "integer", description: "Four-digit year. Defaults to current year." },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        studentId: z.coerce.number().int().positive(),
        month: z.coerce.number().int().min(1).max(12).optional(),
        year: z.coerce.number().int().min(2020).max(2100).optional(),
      })
      .strict(),
    handler: async ({ academyId, user }, args) => {
      const result = await attendanceService.getStudentAttendance(
        academyId,
        args.studentId,
        args.month ?? null,
        args.year ?? null,
        user
      );
      return {
        student: {
          id: result.student.id,
          name: result.student.name,
          rollNo: result.student.rollNo,
          classId: result.student.classId,
          className: result.student.className,
        },
        month: result.month,
        year: result.year,
        totals: result.totals,
        overallPercentage: result.overallPercentage,
        records: (result.records || []).slice(0, 31).map((r) => ({
          date: r.date,
          status: r.status,
          note: r.note || null,
        })),
      };
    },
  },
  {
    name: "list_exams",
    description:
      "List exams with optional filters (classId, status: draft/published). Teachers only see exams for their assigned classes.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        classId: { type: "integer", description: "Optional class ID." },
        status: {
          type: "string",
          enum: ["draft", "published"],
          description: "Optional exam status.",
        },
      },
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        classId: z.coerce.number().int().positive().optional(),
        status: z.enum(["draft", "published"]).optional(),
      })
      .strict(),
    handler: async ({ academyId, user }, args) => {
      const { exams, total } = await examService.getExamsList(academyId, user, {
        classId: args.classId,
        status: args.status,
        page: 1,
        limit: 20,
        offset: 0,
      });
      return {
        total,
        exams: (exams || []).map((e) => ({
          id: e.id,
          classId: e.classId,
          className: e.className,
          classSection: e.classSection,
          name: e.name,
          examType: e.examType,
          startDate: e.startDate,
          sessionLabel: e.sessionLabel,
          status: e.status,
          subjectsCount: e.subjectsCount,
          marksProgress: e.marksProgress,
        })),
      };
    },
  },
  {
    name: "get_exam_results_summary",
    description:
      "Get summary and student results for an exam by examId. Teachers only see their assigned classes and subjects.",
    allowedRoles: ["owner", "staff", "teacher"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        examId: { type: "integer", description: "Numeric exam ID." },
      },
      required: ["examId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        examId: z.coerce.number().int().positive(),
      })
      .strict(),
    handler: async ({ academyId, user }, args) => {
      const res = await examService.getExamResults(academyId, user, args.examId);
      return {
        exam: res.exam,
        subjects: res.subjects,
        summary: res.summary,
        totalStudentsInResult: (res.results || []).length,
        results: (res.results || []).slice(0, 25).map((r) => ({
          studentId: r.studentId,
          studentName: r.studentName,
          rollNo: r.rollNo,
          totalMarks: r.totalMarks,
          totalObtained: r.totalObtained,
          percentage: r.percentage,
          grade: r.grade,
          status: r.status,
          position: r.position ?? null,
          subjects: r.subjects,
        })),
      };
    },
  },

  // =========================================================================
  // PARENT PORTAL TOOLS (STRICTLY SCOPED TO PARENT'S OWN CHILDREN)
  // =========================================================================
  {
    name: "get_my_children",
    description:
      "List the children linked to the logged-in parent account with their class, current month attendance percentage, pending fee, and latest published result.",
    allowedRoles: ["parent"],
    parametersJsonSchema: emptyJsonSchema,
    zodSchema: emptyObjectSchema,
    handler: async ({ userId, academyId }) => {
      const children = await parentService.getChildrenList(userId, academyId);
      return {
        children: (children || []).map((c) => ({
          id: c.id,
          name: c.name,
          rollNo: c.rollNo,
          className: c.className,
          classSection: c.classSection,
          status: c.status,
          attendancePercentageThisMonth: c.attendancePercentageThisMonth,
          pendingFee: c.pendingFee,
          latestResult: c.latestResult,
        })),
      };
    },
  },
  {
    name: "get_child_attendance",
    description:
      "Get attendance summary and daily records for one of the parent's own children by studentId.",
    allowedRoles: ["parent"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        studentId: { type: "integer", description: "The child's student ID." },
        month: { type: "integer", description: "Month (1-12). Defaults to current month." },
        year: { type: "integer", description: "Year (e.g. 2026). Defaults to current year." },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        studentId: z.coerce.number().int().positive(),
        month: z.coerce.number().int().min(1).max(12).optional(),
        year: z.coerce.number().int().min(2020).max(2100).optional(),
      })
      .strict(),
    handler: async ({ userId, academyId }, args) => {
      const att = await parentService.getChildAttendance(userId, args.studentId, academyId, {
        month: args.month,
        year: args.year,
      });
      return {
        student: att.student,
        month: att.month,
        monthName: att.monthName,
        year: att.year,
        summary: att.summary,
        records: (att.records || []).slice(0, 31),
      };
    },
  },
  {
    name: "get_child_fees",
    description:
      "Get fee ledger, current due amount, total outstanding balance, and monthly invoices for one of the parent's own children by studentId.",
    allowedRoles: ["parent"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        studentId: { type: "integer", description: "The child's student ID." },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        studentId: z.coerce.number().int().positive(),
      })
      .strict(),
    handler: async ({ userId, academyId }, args) => {
      const feeData = await parentService.getChildFees(userId, args.studentId, academyId);
      return {
        student: feeData.student,
        currentDueAmount: feeData.currentDueAmount,
        totalOutstanding: feeData.totalOutstanding,
        fees: (feeData.fees || []).slice(0, 12).map((f) => ({
          feeId: f.feeId,
          month: f.month,
          monthName: f.monthName,
          year: f.year,
          amount: f.amount,
          lateFee: f.lateFee,
          totalPayable: f.totalPayable,
          paidAmount: f.paidAmount,
          balance: f.balance,
          dueDate: f.dueDate,
          status: f.status,
          isOverdue: f.isOverdue,
        })),
      };
    },
  },
  {
    name: "get_child_published_results",
    description:
      "Get published exam results for one of the parent's own children by studentId.",
    allowedRoles: ["parent"],
    parametersJsonSchema: {
      type: "object",
      properties: {
        studentId: { type: "integer", description: "The child's student ID." },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
    zodSchema: z
      .object({
        studentId: z.coerce.number().int().positive(),
      })
      .strict(),
    handler: async ({ userId, academyId }, args) => {
      return parentService.getChildResults(userId, args.studentId, academyId);
    },
  },
  {
    name: "get_parent_notices",
    description: "Get academy and class notices visible to the logged-in parent.",
    allowedRoles: ["parent"],
    parametersJsonSchema: emptyJsonSchema,
    zodSchema: emptyObjectSchema,
    handler: async ({ userId, academyId }) => {
      const notices = await parentService.getParentNotices(userId, academyId);
      return {
        total: notices.length,
        notices: notices.slice(0, 15).map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          audience: n.audience,
          className: n.className,
          isPinned: n.isPinned,
          isRead: n.isRead,
          authorName: n.authorName,
          createdAt: n.createdAt,
        })),
      };
    },
  },
  {
    name: "get_academy_contact",
    description: "Get the academy's official contact details (name, phone, email, address, city, WhatsApp link).",
    allowedRoles: ["parent"],
    parametersJsonSchema: emptyJsonSchema,
    zodSchema: emptyObjectSchema,
    allowContactKeys: true,
    handler: async ({ academyId }) => parentService.getAcademyContact(academyId),
  },
];

const TOOL_MAP = new Map(TOOL_DEFINITIONS.map((t) => [t.name, t]));

/**
 * Returns only the tool definitions allowed for the given role.
 */
export function getToolsForRole(role) {
  return TOOL_DEFINITIONS.filter((tool) => tool.allowedRoles.includes(role));
}

/**
 * Converts allowed tools into Gemini `FunctionDeclaration[]` payloads.
 */
export function getGeminiFunctionDeclarationsForRole(role) {
  return getToolsForRole(role).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: tool.parametersJsonSchema,
  }));
}

/**
 * Inserts a non-sensitive audit log row into chat_tool_audit_logs.
 */
export async function logToolExecutionAudit({
  academyId,
  userId,
  conversationId = null,
  userRole,
  toolName,
  status,
  durationMs = 0,
}) {
  try {
    await query(
      `INSERT INTO chat_tool_audit_logs
         (academy_id, user_id, conversation_id, user_role, tool_name, status, duration_ms)
       VALUES (:academyId, :userId, :conversationId, :userRole, :toolName, :status, :durationMs)`,
      {
        academyId: Number(academyId),
        userId: userId ? Number(userId) : null,
        conversationId: conversationId ? Number(conversationId) : null,
        userRole,
        toolName: String(toolName).slice(0, 100),
        status,
        durationMs: Math.max(0, Math.round(durationMs)),
      }
    );
  } catch {
    // Audit logging failures should never crash user queries
  }
}

/**
 * Executes a single read-only tool call after enforcing role authorization and Zod validation.
 * Strips all sensitive fields from the returned result before giving it to Gemini.
 */
export async function executeChatTool({ user, teacherScope = null, conversationId = null }, toolName, rawArgs) {
  const startedAt = Date.now();
  const tool = TOOL_MAP.get(toolName);

  if (!tool) {
    await logToolExecutionAudit({
      academyId: user.academyId,
      userId: user.id,
      conversationId,
      userRole: user.role,
      toolName: toolName || "unknown",
      status: "denied",
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      error: `Tool '${toolName}' does not exist.`,
    };
  }

  if (!tool.allowedRoles.includes(user.role)) {
    await logToolExecutionAudit({
      academyId: user.academyId,
      userId: user.id,
      conversationId,
      userRole: user.role,
      toolName,
      status: "denied",
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      error: `Role '${user.role}' is not permitted to use tool '${toolName}'.`,
    };
  }

  let parsedArgs;
  try {
    parsedArgs = tool.zodSchema.parse(rawArgs && typeof rawArgs === "object" ? rawArgs : {});
  } catch (err) {
    await logToolExecutionAudit({
      academyId: user.academyId,
      userId: user.id,
      conversationId,
      userRole: user.role,
      toolName,
      status: "error",
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      error: `Invalid parameters for '${toolName}': ${err.errors?.[0]?.message || err.message}`,
    };
  }

  try {
    const context = {
      academyId: Number(user.academyId),
      userId: Number(user.id),
      role: user.role,
      user: {
        ...user,
        id: Number(user.id),
        academyId: Number(user.academyId),
        teacherScope: teacherScope ?? user.teacherScope ?? null,
      },
      teacherScope: teacherScope ?? user.teacherScope ?? null,
    };

    const rawResult = await tool.handler(context, parsedArgs);
    const sanitized = stripSensitiveFields(rawResult, {
      allowContactKeys: Boolean(tool.allowContactKeys),
    });

    await logToolExecutionAudit({
      academyId: context.academyId,
      userId: context.userId,
      conversationId,
      userRole: context.role,
      toolName,
      status: "success",
      durationMs: Date.now() - startedAt,
    });

    return {
      ok: true,
      output: sanitized,
    };
  } catch (err) {
    await logToolExecutionAudit({
      academyId: user.academyId,
      userId: user.id,
      conversationId,
      userRole: user.role,
      toolName,
      status: err?.statusCode === 403 ? "denied" : "error",
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      error: err?.message || `Failed to execute tool '${toolName}'.`,
    };
  }
}

export default {
  getToolsForRole,
  getGeminiFunctionDeclarationsForRole,
  executeChatTool,
  logToolExecutionAudit,
  stripSensitiveFields,
};
