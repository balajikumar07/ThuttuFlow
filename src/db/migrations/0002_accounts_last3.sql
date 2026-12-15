-- Accounts may save "X" + 3 digits when the bank's SMS shows only 3 (ICICI: "Acct XX123").
-- SQLite can't change a CHECK in place, so the table is rebuilt. Migrations run inside one
-- transaction, where foreign_keys can't be switched off. So: copy the rows aside, swap in
-- the new empty table, then put the rows back into it. Foreign-key checks are deferred to
-- COMMIT, and re-inserting each account settles the links that point at it.
PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__accounts_copy` AS SELECT "id", "type", "nickname", "bank_name", "last4", "sms_keyword", "sms_tracking", "credit_limit", "statement_day", "due_day", "created_at", "archived_at" FROM `accounts`;--> statement-breakpoint
CREATE TABLE `__new_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`nickname` text NOT NULL,
	`bank_name` text,
	`last4` text,
	`sms_keyword` text,
	`sms_tracking` integer DEFAULT true NOT NULL,
	`credit_limit` integer,
	`statement_day` integer,
	`due_day` integer,
	`created_at` integer NOT NULL,
	`archived_at` integer,
	CONSTRAINT "accounts_type_ck" CHECK("__new_accounts"."type" IN ('bank','card','cash')),
	CONSTRAINT "accounts_last4_ck" CHECK(("__new_accounts"."type" = 'cash' AND "__new_accounts"."last4" IS NULL) OR ("__new_accounts"."type" <> 'cash' AND "__new_accounts"."last4" IS NOT NULL AND ("__new_accounts"."last4" GLOB '[0-9][0-9][0-9][0-9]' OR "__new_accounts"."last4" GLOB 'X[0-9][0-9][0-9]'))),
	CONSTRAINT "accounts_limit_ck" CHECK("__new_accounts"."credit_limit" IS NULL OR "__new_accounts"."credit_limit" >= 0),
	CONSTRAINT "accounts_stmt_ck" CHECK("__new_accounts"."statement_day" IS NULL OR "__new_accounts"."statement_day" BETWEEN 1 AND 31),
	CONSTRAINT "accounts_due_ck" CHECK("__new_accounts"."due_day" IS NULL OR "__new_accounts"."due_day" BETWEEN 1 AND 31)
);
--> statement-breakpoint
DROP TABLE `accounts`;--> statement-breakpoint
ALTER TABLE `__new_accounts` RENAME TO `accounts`;--> statement-breakpoint
INSERT INTO `accounts`("id", "type", "nickname", "bank_name", "last4", "sms_keyword", "sms_tracking", "credit_limit", "statement_day", "due_day", "created_at", "archived_at") SELECT "id", "type", "nickname", "bank_name", "last4", "sms_keyword", "sms_tracking", "credit_limit", "statement_day", "due_day", "created_at", "archived_at" FROM `__accounts_copy`;--> statement-breakpoint
DROP TABLE `__accounts_copy`;
