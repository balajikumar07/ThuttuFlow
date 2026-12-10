-- Career timeline is append-only (CLAUDE.md hard rule, brief §4 roles).
-- 1) Roles can never be deleted.
CREATE TRIGGER `roles_no_delete` BEFORE DELETE ON `roles`
BEGIN
  SELECT RAISE(ABORT, 'roles are append-only');
END;
--> statement-breakpoint
-- 2) An archived role (end_month already set) can never change.
CREATE TRIGGER `roles_archived_read_only` BEFORE UPDATE ON `roles`
WHEN OLD.`end_month` IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'archived roles are read-only');
END;
--> statement-breakpoint
-- 3) The current role may only be closed (end_month set, not before its start).
CREATE TRIGGER `roles_current_close_only` BEFORE UPDATE ON `roles`
WHEN OLD.`end_month` IS NULL AND (
  NEW.`id` IS NOT OLD.`id` OR
  NEW.`company` IS NOT OLD.`company` OR
  NEW.`title` IS NOT OLD.`title` OR
  NEW.`start_month` IS NOT OLD.`start_month` OR
  NEW.`monthly_salary` IS NOT OLD.`monthly_salary` OR
  NEW.`note` IS NOT OLD.`note` OR
  NEW.`created_at` IS NOT OLD.`created_at` OR
  NEW.`end_month` IS NULL OR
  NEW.`end_month` < OLD.`start_month`
)
BEGIN
  SELECT RAISE(ABORT, 'the current role can only be closed');
END;
