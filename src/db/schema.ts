/**
 * Thuttu Flow database schema (brief §4).
 * - Money columns are INTEGER paise. Never REAL.
 * - Times are UTC epoch ms (INTEGER).
 * - Booleans are INTEGER 0/1 (Drizzle mode 'boolean').
 * After changing this file run `npm run db:generate` and commit the new migration.
 */
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const id = () => integer('id').primaryKey({ autoIncrement: true });
const bool = (name: string) => integer(name, { mode: 'boolean' });

/** key → value. Typed access in src/db/queries/settings.ts. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const accounts = sqliteTable(
  'accounts',
  {
    id: id(),
    type: text('type', { enum: ['bank', 'card', 'cash'] }).notNull(),
    nickname: text('nickname').notNull(),
    bankName: text('bank_name'),
    /** Exactly 4 digits. Never the full number. Null for cash. */
    last4: text('last4'),
    smsKeyword: text('sms_keyword'),
    smsTracking: bool('sms_tracking').notNull().default(true),
    /** Cards only, paise. */
    creditLimit: integer('credit_limit'),
    statementDay: integer('statement_day'),
    dueDay: integer('due_day'),
    createdAt: integer('created_at').notNull(),
    archivedAt: integer('archived_at'),
  },
  (t) => [
    check('accounts_type_ck', sql`${t.type} IN ('bank','card','cash')`),
    check(
      'accounts_last4_ck',
      sql`(${t.type} = 'cash' AND ${t.last4} IS NULL) OR (${t.type} <> 'cash' AND ${t.last4} IS NOT NULL AND (${t.last4} GLOB '[0-9][0-9][0-9][0-9]' OR ${t.last4} GLOB 'X[0-9][0-9][0-9]'))`,
    ),
    check('accounts_limit_ck', sql`${t.creditLimit} IS NULL OR ${t.creditLimit} >= 0`),
    check('accounts_stmt_ck', sql`${t.statementDay} IS NULL OR ${t.statementDay} BETWEEN 1 AND 31`),
    check('accounts_due_ck', sql`${t.dueDay} IS NULL OR ${t.dueDay} BETWEEN 1 AND 31`),
  ],
);

export const categories = sqliteTable(
  'categories',
  {
    id: id(),
    /** expense | extra (extra-money sources) | system (Salary, Transfer, Card bill…) */
    kind: text('kind', { enum: ['expense', 'extra', 'system'] }).notNull(),
    name: text('name').notNull(),
    /** Lucide icon key, see src/components/Icon.tsx */
    icon: text('icon').notNull(),
    colorSlot: integer('color_slot').notNull(),
    sort: integer('sort').notNull().default(0),
    isDefault: bool('is_default').notNull().default(false),
    /** Stable code for system categories ('salary', 'transfer'…), null for user ones. */
    systemCode: text('system_code'),
    archivedAt: integer('archived_at'),
  },
  (t) => [
    check('categories_kind_ck', sql`${t.kind} IN ('expense','extra','system')`),
    check('categories_slot_ck', sql`${t.colorSlot} BETWEEN 0 AND 6`),
    uniqueIndex('categories_kind_name_uq').on(t.kind, t.name),
    uniqueIndex('categories_system_code_uq').on(t.systemCode),
  ],
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: id(),
    kind: text('kind', { enum: ['expense', 'income', 'transfer'] }).notNull(),
    subtype: text('subtype', {
      enum: ['card_bill', 'self_transfer', 'debt_repayment', 'borrowed_in'],
    }),
    /** paise, always > 0, never signed */
    amount: integer('amount').notNull(),
    occurredAt: integer('occurred_at').notNull(),
    accountId: integer('account_id').references(() => accounts.id),
    toAccountId: integer('to_account_id').references(() => accounts.id),
    categoryId: integer('category_id').references(() => categories.id),
    merchant: text('merchant'),
    note: text('note'),
    mode: text('mode'),
    upiApp: text('upi_app'),
    source: text('source', { enum: ['sms', 'manual'] }).notNull(),
    /** UTR / Ref No / auth code from the SMS. */
    ref: text('ref'),
    dedupeKey: text('dedupe_key'),
    needsReview: bool('needs_review').notNull().default(false),
    linkedTxId: integer('linked_tx_id'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    check('tx_amount_ck', sql`${t.amount} > 0`),
    check('tx_kind_ck', sql`${t.kind} IN ('expense','income','transfer')`),
    check('tx_source_ck', sql`${t.source} IN ('sms','manual')`),
    check(
      'tx_subtype_ck',
      sql`${t.subtype} IS NULL OR ${t.subtype} IN ('card_bill','self_transfer','debt_repayment','borrowed_in')`,
    ),
    uniqueIndex('tx_dedupe_uq').on(t.dedupeKey),
    index('tx_occurred_idx').on(t.occurredAt),
    index('tx_account_idx').on(t.accountId),
    index('tx_category_idx').on(t.categoryId),
    index('tx_review_idx').on(t.needsReview),
  ],
);

export const merchantRules = sqliteTable('merchant_rules', {
  id: id(),
  /** case-insensitive "contains" */
  keyword: text('keyword').notNull(),
  categoryId: integer('category_id')
    .notNull()
    .references(() => categories.id),
  createdAt: integer('created_at').notNull(),
});

export const ignoredSenders = sqliteTable(
  'ignored_senders',
  {
    id: id(),
    type: text('type', { enum: ['sender', 'keyword'] }).notNull(),
    pattern: text('pattern').notNull(),
  },
  (t) => [check('ignored_type_ck', sql`${t.type} IN ('sender','keyword')`)],
);

/** One row per category; the limit applies to every month. */
export const budgets = sqliteTable(
  'budgets',
  {
    categoryId: integer('category_id')
      .primaryKey()
      .references(() => categories.id),
    monthlyLimit: integer('monthly_limit').notNull(),
  },
  (t) => [check('budgets_limit_ck', sql`${t.monthlyLimit} > 0`)],
);

export const borrowings = sqliteTable(
  'borrowings',
  {
    id: id(),
    direction: text('direction', { enum: ['borrowed', 'lent'] }).notNull(),
    person: text('person').notNull(),
    amount: integer('amount').notNull(),
    borrowedOn: integer('borrowed_on').notNull(),
    dueDate: integer('due_date'),
    plan: text('plan', { enum: ['this_month', 'next_month', 'custom'] }).notNull(),
    receivedVia: text('received_via', { enum: ['cash', 'bank'] }).notNull(),
    note: text('note'),
    status: text('status', { enum: ['active', 'settled'] })
      .notNull()
      .default('active'),
    settledOn: integer('settled_on'),
  },
  (t) => [
    check('borrow_amount_ck', sql`${t.amount} > 0`),
    check('borrow_dir_ck', sql`${t.direction} IN ('borrowed','lent')`),
    check('borrow_status_ck', sql`${t.status} IN ('active','settled')`),
    index('borrow_status_idx').on(t.status),
  ],
);

export const borrowPayments = sqliteTable(
  'borrow_payments',
  {
    id: id(),
    borrowingId: integer('borrowing_id')
      .notNull()
      .references(() => borrowings.id),
    amount: integer('amount').notNull(),
    paidOn: integer('paid_on').notNull(),
    method: text('method', { enum: ['cash', 'bank'] }).notNull(),
    linkedTxId: integer('linked_tx_id').references(() => transactions.id),
    note: text('note'),
  },
  (t) => [
    check('bpay_amount_ck', sql`${t.amount} > 0`),
    index('bpay_borrowing_idx').on(t.borrowingId),
  ],
);

/**
 * Career timeline. Append-only: rows can never be deleted, and once `end_month` is set
 * (archived) the row can never change. Enforced by triggers in migration 0001.
 */
export const roles = sqliteTable(
  'roles',
  {
    id: id(),
    company: text('company').notNull(),
    title: text('title').notNull(),
    /** YYYY-MM */
    startMonth: text('start_month').notNull(),
    /** YYYY-MM, null for the current role */
    endMonth: text('end_month'),
    monthlySalary: integer('monthly_salary').notNull(),
    note: text('note'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    check('roles_start_ck', sql`${t.startMonth} GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'`),
    check(
      'roles_end_ck',
      sql`${t.endMonth} IS NULL OR ${t.endMonth} GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'`,
    ),
    check('roles_salary_ck', sql`${t.monthlySalary} >= 0`),
  ],
);

/** Native SMS ingest queue. The body is encrypted and deleted right after parsing. */
export const pendingSms = sqliteTable('pending_sms', {
  id: id(),
  receivedAt: integer('received_at').notNull(),
  sender: text('sender').notNull(),
  bodyEncrypted: text('body_encrypted'),
  processed: bool('processed').notNull().default(false),
});

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Role = typeof roles.$inferSelect;
