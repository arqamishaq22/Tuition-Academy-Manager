import { Router } from "express";
import { pool } from "../config/db.js";
import { sendSuccess } from "../utils/response.js";
import authRoutes from "./auth.routes.js";
import studentRoutes from "./student.routes.js";
import classRoutes from "./class.routes.js";
import teacherRoutes from "./teacher.routes.js";
import attendanceRoutes from "./attendance.routes.js";
import feeRoutes from "./fee.routes.js";
import examRoutes from "./exam.routes.js";
import dashboardRoutes from "./dashboard.routes.js";
import reportRoutes from "./report.routes.js";
import parentRoutes from "./parent.routes.js";
import noticeRoutes from "./notice.routes.js";
import settingRoutes from "./setting.routes.js";
import reminderRoutes from "./reminder.routes.js";
import adminRoutes from "./admin.routes.js";
import chatRoutes from "./chat.routes.js";

const router = Router();

/**
 * Health check endpoint.
 * Runs 'SELECT 1' against the database and returns service status.
 */
router.get("/health", async (req, res, next) => {
  try {
    let dbStatus = "connected";
    let dbLatencyMs = 0;
    const start = Date.now();
    try {
      await pool.query("SELECT 1");
      dbLatencyMs = Date.now() - start;
    } catch {
      dbStatus = "disconnected";
    }

    const memoryUsage = process.memoryUsage();
    const isHealthy = dbStatus === "connected";

    const healthData = {
      status: isHealthy ? "healthy" : "degraded",
      db: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
      },
      uptime: Math.floor(process.uptime()),
      memory: {
        rss: `${Math.round(memoryUsage.rss / 1024 / 1024)} MB`,
        heapUsed: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)} MB`,
        heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)} MB`,
      },
      version: process.env.npm_package_version || "1.0.0",
      timestamp: new Date().toISOString(),
    };

    if (!isHealthy) {
      return res.status(503).json({
        success: false,
        message: "Service degraded: Database connection unavailable",
        data: healthData,
      });
    }

    return sendSuccess(res, healthData);
  } catch (error) {
    next(error);
  }
});

// Mount modular sub-routers
router.use("/auth", authRoutes);
router.use("/students", studentRoutes);
router.use("/classes", classRoutes);
router.use("/teachers", teacherRoutes);
router.use("/attendance", attendanceRoutes);
router.use("/fees", feeRoutes);
router.use("/exams", examRoutes);
router.use("/results", examRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/reports", reportRoutes);
router.use("/parent", parentRoutes);
router.use("/notices", noticeRoutes);
router.use("/settings", settingRoutes);
router.use("/reminders", reminderRoutes);
router.use("/admin", adminRoutes);
router.use("/chat", chatRoutes);

export default router;

