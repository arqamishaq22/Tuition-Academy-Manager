import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { roleGuard } from "../middleware/roleGuard.js";
import { attachTeacherScope } from "../middleware/attachTeacherScope.js";
import { validate } from "../middleware/validate.js";
import { uploadCsv, uploadStudentPhoto, validateRealFileType } from "../middleware/upload.js";
import { bulkAndExportRateLimiter } from "../middleware/rateLimiters.js";
import {
  createStudentSchema,
  updateStudentRouteSchema,
  promoteStudentRouteSchema,
  promoteClassSchema,
} from "../validators/student.validator.js";
import { idParamSchema } from "../validators/common.validator.js";
import studentController from "../controllers/student.controller.js";

const router = Router();

// Require authentication for all student routes
router.use(authenticate);

// 1. Export students as CSV (Placed before /:id)
router.get(
  "/export",
  roleGuard("owner", "staff"),
  bulkAndExportRateLimiter,
  studentController.exportStudents
);

// 2. Bulk Import via CSV upload
router.post(
  "/bulk-import",
  roleGuard("owner", "staff"),
  bulkAndExportRateLimiter,
  uploadCsv.single("file"),
  validateRealFileType,
  studentController.bulkImport
);

// 3. Promote whole class to next class
router.post(
  "/promote-class",
  roleGuard("owner", "staff"),
  validate(promoteClassSchema),
  studentController.promoteClass
);

// 4. List all students (Teacher has scoped read-only access)
router.get(
  "/",
  roleGuard("owner", "staff", "teacher"),
  attachTeacherScope(),
  studentController.getAllStudents
);

// 4b. Get next available roll number
router.get(
  "/next-roll-no",
  roleGuard("owner", "staff"),
  studentController.getNextRollNo
);

// 5. Get single student details (Teacher has scoped read-only access)
router.get(
  "/:id",
  roleGuard("owner", "staff", "teacher"),
  attachTeacherScope(),
  validate(idParamSchema),
  studentController.getStudentById
);

// 6. Create student
router.post(
  "/",
  roleGuard("owner", "staff"),
  validate(createStudentSchema),
  studentController.createStudent
);

// 7. Update student (PUT & PATCH)
router.put(
  "/:id",
  roleGuard("owner", "staff"),
  validate(updateStudentRouteSchema),
  studentController.updateStudent
);
router.patch(
  "/:id",
  roleGuard("owner", "staff"),
  validate(updateStudentRouteSchema),
  studentController.updateStudent
);

// 8. Soft Delete student
router.delete(
  "/:id",
  roleGuard("owner", "staff"),
  validate(idParamSchema),
  studentController.deleteStudent
);

// 9. Upload student photo (max 2MB, JPG/PNG)
router.post(
  "/:id/photo",
  roleGuard("owner", "staff"),
  validate(idParamSchema),
  uploadStudentPhoto.single("photo"),
  validateRealFileType,
  studentController.uploadPhoto
);

// 10. Promote individual student
router.post(
  "/:id/promote",
  roleGuard("owner", "staff"),
  validate(promoteStudentRouteSchema),
  studentController.promoteStudent
);

export default router;
