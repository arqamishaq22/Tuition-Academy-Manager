import { query } from "../config/db.js";
import ApiError from "./ApiError.js";

/**
 * Resolves the operational scope for a teacher user.
 *
 * @param {number} userId - The user's ID (from users.id)
 * @param {number} academyId - The academy ID
 * @returns {Promise<{ teacherId: number|null, classIds: number[], subjectIds: number[], assignments: Array<{ classId: number, subjectId: number }> }>}
 */
export async function getTeacherScope(userId, academyId) {
  // 1. Find teacher record linked to user_id
  const teachers = await query(
    `SELECT id, name FROM teachers 
     WHERE user_id = :userId AND academy_id = :academyId AND is_active = TRUE
     LIMIT 1`,
    { userId, academyId }
  );

  if (!teachers || teachers.length === 0) {
    return {
      teacherId: null,
      classIds: [],
      subjectIds: [],
      assignments: [],
    };
  }

  const teacherId = Number(teachers[0].id);

  // 2. Fetch all subject assignments from class_subjects
  // Join classes to ensure class belongs to academy, is active and not deleted
  const assignmentRows = await query(
    `SELECT cs.class_id, cs.subject_id 
     FROM class_subjects cs
     JOIN classes c ON cs.class_id = c.id
     WHERE cs.teacher_id = :teacherId 
       AND c.academy_id = :academyId 
       AND c.deleted_at IS NULL
       AND c.is_active = TRUE`,
    { teacherId, academyId }
  );

  // 3. Fetch classes where this teacher is assigned as class teacher (classes.teacher_id)
  const classTeacherRows = await query(
    `SELECT id AS class_id FROM classes 
     WHERE teacher_id = :teacherId 
       AND academy_id = :academyId 
       AND deleted_at IS NULL
       AND is_active = TRUE`,
    { teacherId, academyId }
  );

  const classIdSet = new Set();
  const subjectIdSet = new Set();
  const assignments = [];

  for (const r of assignmentRows) {
    const cId = Number(r.class_id);
    const sId = Number(r.subject_id);
    classIdSet.add(cId);
    subjectIdSet.add(sId);
    assignments.push({ classId: cId, subjectId: sId });
  }

  for (const r of classTeacherRows) {
    classIdSet.add(Number(r.class_id));
  }

  return {
    teacherId,
    classIds: Array.from(classIdSet),
    subjectIds: Array.from(subjectIdSet),
    assignments,
  };
}

/**
 * Express middleware to attach teacherScope to req for teacher routes.
 * Owner and staff are never limited (req.teacherScope = null).
 * Parents are not allowed (403 Forbidden).
 * Teachers have their scope resolved and attached to req.teacherScope.
 */
export function attachTeacherScope() {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return next(ApiError.unauthorized("Authentication required prior to scope resolution."));
      }

      const role = req.user.role;

      if (role === "parent") {
        return next(ApiError.forbidden("Parents are not authorized to access this resource."));
      }

      if (role === "owner" || role === "staff") {
        req.teacherScope = null; // Unrestricted access
        return next();
      }

      if (role === "teacher") {
        const userId = req.user.id || req.user.sub;
        const scope = await getTeacherScope(userId, req.user.academyId);
        req.teacherScope = scope;
        return next();
      }

      return next(ApiError.forbidden("Unauthorized role for teacher-scoped routes."));
    } catch (err) {
      next(err);
    }
  };
}

export default {
  getTeacherScope,
  attachTeacherScope,
};
