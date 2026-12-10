CREATE TABLE `accounts` (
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
	CONSTRAINT "accounts_type_ck" CHECK("accounts"."type" IN ('bank','card','cash')),
	CONSTRAINT "accounts_last4_ck" CHECK(("accounts"."type" = 'cash' AND "accounts"."last4" IS NULL) OR ("accounts"."type" <> 'cash' AND "accounts"."last4" IS NOT NULL AND "accounts"."last4" GLOB '[0-9][0-9][0-9][0-9]')),
	CONSTRAINT "accounts_limit_ck" CHECK("accounts"."credit_limit" IS NULL OR "accounts"."credit_limit" >= 0),
	CONSTRAINT "accounts_stmt_ck" CHECK("accounts"."statement_day" IS NULL OR "accounts"."statement_day" BETWEEN 1 AND 31),
	CONSTRAINT "accounts_due_ck" CHECK("accounts"."due_day" IS NULL OR "accounts"."due_day" BETWEEN 1 AND 31)
);
--> statement-breakpoint
CREATE TABLE `borrow_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`borrowing_id` integer NOT NULL,
	`amount` integer NOT NULL,
	`paid_on` integer NOT NULL,
	`method` text NOT NULL,
	`linked_tx_id` integer,
	`note` text,
	FOREIGN KEY (`borrowing_id`) REFERENCES `borrowings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`linked_tx_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "bpay_amount_ck" CHECK("borrow_payments"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX `bpay_borrowing_idx` ON `borrow_payments` (`borrowing_id`);--> statement-breakpoint
CREATE TABLE `borrowings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`direction` text NOT NULL,
	`person` text NOT NULL,
	`amount` integer NOT NULL,
	`borrowed_on` integer NOT NULL,
	`due_date` integer,
	`plan` text NOT NULL,
	`received_via` text NOT NULL,
	`note` text,
	`status` text DEFAULT 'active' NOT NULL,
	`settled_on` integer,
	CONSTRAINT "borrow_amount_ck" CHECK("borrowings"."amount" > 0),
	CONSTRAINT "borrow_dir_ck" CHECK("borrowings"."direction" IN ('borrowed','lent')),
	CONSTRAINT "borrow_status_ck" CHECK("borrowings"."status" IN ('active','settled'))
);
--> statement-breakpoint
CREATE INDEX `borrow_status_idx` ON `borrowings` (`status`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`category_id` integer PRIMARY KEY NOT NULL,
	`monthly_limit` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "budgets_limit_ck" CHECK("budgets"."monthly_limit" > 0)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`color_slot` integer NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`system_code` text,
	`archived_at` integer,
	CONSTRAINT "categories_kind_ck" CHECK("categories"."kind" IN ('expense','extra','system')),
	CONSTRAINT "categories_slot_ck" CHECK("categories"."color_slot" BETWEEN 0 AND 6)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_kind_name_uq` ON `categories` (`kind`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_system_code_uq` ON `categories` (`system_code`);--> statement-breakpoint
CREATE TABLE `ignored_senders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`pattern` text NOT NULL,
	CONSTRAINT "ignored_type_ck" CHECK("ignored_senders"."type" IN ('sender','keyword'))
);
--> statement-breakpoint
CREATE TABLE `merchant_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`keyword` text NOT NULL,
	`category_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pending_sms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`received_at` integer NOT NULL,
	`sender` text NOT NULL,
	`body_encrypted` text,
	`processed` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company` text NOT NULL,
	`title` text NOT NULL,
	`start_month` text NOT NULL,
	`end_month` text,
	`monthly_salary` integer NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	CONSTRAINT "roles_start_ck" CHECK("roles"."start_month" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
	CONSTRAINT "roles_end_ck" CHECK("roles"."end_month" IS NULL OR "roles"."end_month" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
	CONSTRAINT "roles_salary_ck" CHECK("roles"."monthly_salary" >= 0)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`subtype` text,
	`amount` integer NOT NULL,
	`occurred_at` integer NOT NULL,
	`account_id` integer,
	`to_account_id` integer,
	`category_id` integer,
	`merchant` text,
	`note` text,
	`mode` text,
	`upi_app` text,
	`source` text NOT NULL,
	`ref` text,
	`dedupe_key` text,
	`needs_review` integer DEFAULT false NOT NULL,
	`linked_tx_id` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tx_amount_ck" CHECK("transactions"."amount" > 0),
	CONSTRAINT "tx_kind_ck" CHECK("transactions"."kind" IN ('expense','income','transfer')),
	CONSTRAINT "tx_source_ck" CHECK("transactions"."source" IN ('sms','manual')),
	CONSTRAINT "tx_subtype_ck" CHECK("transactions"."subtype" IS NULL OR "transactions"."subtype" IN ('card_bill','self_transfer','debt_repayment','borrowed_in'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tx_dedupe_uq` ON `transactions` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `tx_occurred_idx` ON `transactions` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `tx_account_idx` ON `transactions` (`account_id`);--> statement-breakpoint
CREATE INDEX `tx_category_idx` ON `transactions` (`category_id`);--> statement-breakpoint
CREATE INDEX `tx_review_idx` ON `transactions` (`needs_review`);