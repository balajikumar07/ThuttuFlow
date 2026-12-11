/**
 * Screen 7 queries: career timeline (append-only), merchant rules, ignored senders,
 * the categories manager and the profile name.
 */
import { and, asc, eq, isNull, isNotNull, sql } from 'drizzle-orm';

import type { Role, ValidRole } from '@/domain/career';

import type { AppDb } from '../client';
import { categories, ignoredSenders, merchantRules, roles, transactions } from '../schema';

/* ---------------- Career ---------------- */

export function listRoles(db: AppDb): Role[] {
  return db
    .select({
      id: roles.id,
      company: roles.company,
      title: roles.title,
      startMonth: roles.startMonth,
      endMonth: roles.endMonth,
      monthlySalary: roles.monthlySalary,
      note: roles.note,
    })
    .from(roles)
    .all();
}

/**
 * 7B Save, one transaction: close the current role at the month before the new start, then
 * insert the new role. The DB triggers refuse any other change to past roles.
 */
export function addRole(db: AppDb, v: ValidRole, now: number): number {
  return db.transaction((tx) => {
    if (v.closeCurrentAt !== null) {
      tx.update(roles).set({ endMonth: v.closeCurrentAt }).where(isNull(roles.endMonth)).run();
    }
    return tx
      .insert(roles)
      .values({
        company: v.company,
        title: v.title,
        startMonth: v.startMonth,
        endMonth: null,
        monthlySalary: v.monthlySalary,
        note: v.note,
        createdAt: now,
      })
      .returning({ id: roles.id })
      .get().id;
  });
}

/* ---------------- 7H · Merchant auto-rules ---------------- */

export interface RuleRow {
  id: number;
  keyword: string;
  categoryId: number;
  category: string;
  icon: string;
  colorSlot: number;
  /** Transactions whose merchant contains the keyword. */
  uses: number;
}

export function listRules(db: AppDb): RuleRow[] {
  return db
    .select({
      id: merchantRules.id,
      keyword: merchantRules.keyword,
      categoryId: merchantRules.categoryId,
      category: categories.name,
      icon: categories.icon,
      colorSlot: categories.colorSlot,
      uses: sql<number>`(select count(*) from transactions t where t.deleted_at is null and lower(coalesce(t.merchant, '')) like '%' || lower("merchant_rules"."keyword") || '%')`,
    })
    .from(merchantRules)
    .innerJoin(categories, eq(categories.id, merchantRules.categoryId))
    .orderBy(asc(merchantRules.keyword))
    .all()
    .map((r) => ({ ...r, uses: Number(r.uses) }));
}

export function deleteRule(db: AppDb, id: number): void {
  db.delete(merchantRules).where(eq(merchantRules.id, id)).run();
}

/** Rule keyword: letters, digits, space, dot, & and -; upper case, max 24. */
export function cleanRuleKeyword(s: string): string {
  return s
    .replace(/[^A-Za-z0-9 .&-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, 24);
}

/* ---------------- 7I · Ignored senders and spam keywords ---------------- */

export interface IgnoredRow {
  id: number;
  type: 'sender' | 'keyword';
  pattern: string;
}

export function listIgnored(db: AppDb): IgnoredRow[] {
  return db.select().from(ignoredSenders).orderBy(asc(ignoredSenders.id)).all();
}

/** "vm-airtel" → "VM-AIRTEL" (A–Z, 0–9 and -, max 12). */
export function cleanSender(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
}

/** Spam keyword: lower case, single spaces, max 30. */
export function cleanSpamKeyword(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 30);
}

/**
 * Adds a sender or keyword. Text with a hyphen or no space that looks like an SMS header
 * (e.g. "VK-PAYTMB") is a sender; anything else is a keyword. Returns false for duplicates
 * or empty input.
 */
export function addIgnored(db: AppDb, type: 'sender' | 'keyword', raw: string): boolean {
  const pattern = type === 'sender' ? cleanSender(raw) : cleanSpamKeyword(raw);
  if (pattern.length < 2) return false;
  const exists = db
    .select({ id: ignoredSenders.id })
    .from(ignoredSenders)
    .where(and(eq(ignoredSenders.type, type), eq(ignoredSenders.pattern, pattern)))
    .get();
  if (exists) return false;
  db.insert(ignoredSenders).values({ type, pattern }).run();
  return true;
}

export function deleteIgnored(db: AppDb, id: number): void {
  db.delete(ignoredSenders).where(eq(ignoredSenders.id, id)).run();
}

/** Looks like a sender header ("VK-PAYTMB", "HDFCBK"): no spaces, mostly capitals. */
export function looksLikeSender(raw: string): boolean {
  const s = raw.trim();
  return /^[A-Za-z0-9]{2}-[A-Za-z0-9]{3,9}$/.test(s) || /^[A-Z0-9]{5,9}$/.test(s);
}

/* ---------------- 7J / 7K · Categories ---------------- */

export interface CategoryRow {
  id: number;
  kind: 'expense' | 'extra';
  name: string;
  icon: string;
  colorSlot: number;
  sort: number;
  isDefault: boolean;
  /** Has a system code (e.g. refund): can be renamed but never archived. */
  locked: boolean;
  uses: number;
}

export function listManagedCategories(db: AppDb, kind: 'expense' | 'extra'): CategoryRow[] {
  return db
    .select({
      id: categories.id,
      kind: categories.kind,
      name: categories.name,
      icon: categories.icon,
      colorSlot: categories.colorSlot,
      sort: categories.sort,
      isDefault: categories.isDefault,
      systemCode: categories.systemCode,
      uses: sql<number>`(select count(*) from transactions t where t.deleted_at is null and t.category_id = "categories"."id")`,
    })
    .from(categories)
    .where(and(eq(categories.kind, kind), isNull(categories.archivedAt)))
    .orderBy(asc(categories.sort), asc(categories.id))
    .all()
    .map(({ systemCode, ...r }) => ({
      ...r,
      kind: r.kind as 'expense' | 'extra',
      locked: systemCode !== null,
      uses: Number(r.uses),
    }));
}

export function archivedCategoryCount(db: AppDb, kind: 'expense' | 'extra'): number {
  return db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, kind), isNotNull(categories.archivedAt)))
    .all().length;
}

export const CATEGORY_NAME_MAX = 24;

export interface CategoryInput {
  kind: 'expense' | 'extra';
  name: string;
  icon: string;
  colorSlot: number;
}

/** Add (id null) or edit a category. 'duplicate' when the name is taken in that kind. */
export function saveCategory(
  db: AppDb,
  id: number | null,
  c: CategoryInput,
): { ok: true; id: number } | { ok: false; error: 'name' | 'duplicate' } {
  const name = c.name.trim().replace(/\s+/g, ' ').slice(0, CATEGORY_NAME_MAX);
  if (!name) return { ok: false, error: 'name' };
  const clash = db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, c.kind), sql`lower(${categories.name}) = ${name.toLowerCase()}`))
    .get();
  if (clash && clash.id !== id) return { ok: false, error: 'duplicate' };
  const colorSlot = Math.min(6, Math.max(0, Math.round(c.colorSlot)));
  if (id !== null) {
    db.update(categories).set({ name, icon: c.icon, colorSlot }).where(eq(categories.id, id)).run();
    return { ok: true, id };
  }
  const last = db
    .select({ s: sql<number>`coalesce(max(${categories.sort}), 0)` })
    .from(categories)
    .where(eq(categories.kind, c.kind))
    .get();
  const newId = db
    .insert(categories)
    .values({
      kind: c.kind,
      name,
      icon: c.icon,
      colorSlot,
      sort: Number(last?.s ?? 0) + 1,
      isDefault: false,
    })
    .returning({ id: categories.id })
    .get().id;
  return { ok: true, id: newId };
}

/** Archive: hidden from pickers; its past transactions keep the category. */
export function archiveCategory(db: AppDb, id: number, now: number): void {
  db.update(categories)
    .set({ archivedAt: now })
    .where(
      and(eq(categories.id, id), sql`${categories.kind} != 'system'`, isNull(categories.systemCode)),
    )
    .run();
}

/** Moves a category one place up or down (swaps sort with its neighbour). */
export function moveCategory(db: AppDb, id: number, dir: -1 | 1): void {
  const row = db.select().from(categories).where(eq(categories.id, id)).get();
  if (!row || row.kind === 'system') return;
  const list = listManagedCategories(db, row.kind as 'expense' | 'extra');
  const i = list.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  db.transaction((tx) => {
    // Re-number the whole list so equal sort values can't block a swap.
    const order = list.map((c) => c.id);
    [order[i], order[j]] = [order[j]!, order[i]!];
    order.forEach((cid, k) => {
      tx.update(categories)
        .set({ sort: k + 1 })
        .where(eq(categories.id, cid))
        .run();
    });
  });
}

/** Count of live transactions (backup summary, erase screen). */
export function liveTxCount(db: AppDb): number {
  return Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(transactions)
      .where(isNull(transactions.deletedAt))
      .get()?.n ?? 0,
  );
}
