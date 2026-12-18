-- ============================================================================
-- Migration 004: Scope student roll_no uniqueness per class (academy_id, class_id, roll_no)
-- ============================================================================

SET @old_idx_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'students'
    AND INDEX_NAME = 'uq_students_academy_roll'
);

SET @drop_old_idx := IF(
  @old_idx_exists > 0,
  'ALTER TABLE students DROP INDEX uq_students_academy_roll',
  'SELECT 1'
);

PREPARE stmt1 FROM @drop_old_idx;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

SET @new_idx_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'students'
    AND INDEX_NAME = 'uq_students_academy_class_roll'
);

SET @add_new_idx := IF(
  @new_idx_exists = 0,
  'ALTER TABLE students ADD UNIQUE KEY uq_students_academy_class_roll (academy_id, class_id, roll_no)',
  'SELECT 1'
);

PREPARE stmt2 FROM @add_new_idx;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
