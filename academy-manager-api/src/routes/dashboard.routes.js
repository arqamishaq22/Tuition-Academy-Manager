import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { roleGuard } from "../middleware/roleGuard.js";
import { attachTeacherScope } from "../middleware/attachTeacherScope.js";
import { validate } from "../middleware/validate.js";
import dashboardController from "../controllers/dashboard.controller.js";
import {
  feesTrendRouteSchema,
  feeStatusRouteSchema,
  feesDueRouteSchema,
  recentActivityRouteSchema,
  loginActivityRouteSchema,
} from "../validators/dashboard.validator.js";

const router = Router();

// Protect all dashboard routes: owner, staff, and teacher
router.use(authenticate, roleGuard("owner", "staff", "teacher"), attachTeacherScope());
router.use((req, res, next) => {
  if (req.user) {
    req.user.teacherScope = req.teacherScope;
  }
  next();
});

// 1. GET /api/v1/dashboard/overview
router.get("/overview", dashboardController.getOverview);

// 2. GET /api/v1/dashboard/fees-trend?months=6 (Owner & Staff only, 403 for teachers)
router.get(
  "/fees-trend",
  roleGuard("owner", "staff"),
  validate(feesTrendRouteSchema),
  dashboardController.getFeesTrend
);

// 3. GET /api/v1/dashboard/fee-status?month=&year= (Owner & Staff only, 403 for teachers)
router.get(
  "/fee-status",
  roleGuard("owner", "staff"),
  validate(feeStatusRouteSchema),
  dashboardController.getFeeStatus
);

// 4. GET /api/v1/dashboard/attendance-weekly
router.get(
  "/attendance-weekly",
  dashboardController.getAttendanceWeekly
);

// 5. GET /api/v1/dashboard/fees-due?days=7 (Owner & Staff only, 403 for teachers)
router.get(
  "/fees-due",
  roleGuard("owner", "staff"),
  validate(feesDueRouteSchema),
  dashboardController.getFeesDue
);

// 6. GET /api/v1/dashboard/recent-activity?limit=10
router.get(
  "/recent-activity",
  validate(recentActivityRouteSchema),
  dashboardController.getRecentActivity
);

// 7. GET /api/v1/dashboard/top-classes
router.get("/top-classes", dashboardController.getTopClasses);

// 8. GET /api/v1/dashboard/login-activity (Owner Only)
router.get(
  "/login-activity",
  roleGuard("owner"),
  validate(loginActivityRouteSchema),
  dashboardController.getLoginActivity
);

export default router;

