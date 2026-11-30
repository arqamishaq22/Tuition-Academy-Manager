import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { roleGuard } from "../middleware/roleGuard.js";
import { validate } from "../middleware/validate.js";
import reminderController from "../controllers/reminder.controller.js";
import {
  feePreviewRouteSchema,
  feeSendRouteSchema,
  absentReminderRouteSchema,
  receiptParamRouteSchema,
  examStudentRouteSchema,
  reminderLogsRouteSchema,
  queueSendRouteSchema,
} from "../validators/reminder.validator.js";

const router = Router();

// Protect all reminders endpoints
router.use(authenticate);

// 1. POST /api/v1/reminders/fees/preview
router.post(
  "/fees/preview",
  roleGuard("owner", "staff"),
  validate(feePreviewRouteSchema),
  reminderController.previewFeeReminders
);

// 2. POST /api/v1/reminders/fees/send
router.post(
  "/fees/send",
  roleGuard("owner", "staff"),
  validate(feeSendRouteSchema),
  reminderController.sendFeeReminders
);

// 3. POST /api/v1/reminders/absent (Teachers, staff, owner)
router.post(
  "/absent",
  roleGuard("owner", "staff", "teacher"),
  validate(absentReminderRouteSchema),
  reminderController.previewAbsentReminders
);

// 4. POST /api/v1/reminders/receipt/:paymentId
router.post(
  "/receipt/:paymentId",
  roleGuard("owner", "staff"),
  validate(receiptParamRouteSchema),
  reminderController.buildReceiptReminder
);

// 5. POST /api/v1/reminders/result/:examId/:studentId (Teachers, staff, owner)
router.post(
  "/result/:examId/:studentId",
  roleGuard("owner", "staff", "teacher"),
  validate(examStudentRouteSchema),
  reminderController.buildResultReminder
);

// 6. GET /api/v1/reminders/logs
router.get(
  "/logs",
  roleGuard("owner", "staff"),
  validate(reminderLogsRouteSchema),
  reminderController.getReminderLogs
);

// 7. GET /api/v1/reminders/queue
router.get("/queue", roleGuard("owner", "staff"), reminderController.getQueuedReminders);

// 8. POST /api/v1/reminders/queue/send
router.post(
  "/queue/send",
  roleGuard("owner", "staff"),
  validate(queueSendRouteSchema),
  reminderController.sendQueuedReminders
);

export default router;
