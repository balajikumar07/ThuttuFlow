/**
 * Screen 7 career rules (brief §4 roles, §7.11). The timeline is append-only:
 * adding a role closes the current one at the month before the new start and inserts the new
 * one in one transaction. Past roles are never edited (also enforced by DB triggers).
 * Months are "YYYY-MM" strings; durations count both the start and the end month.
 */
import { addMonthsYM, parseMonthKey, toMonthKey, type MonthKey } from './dates';
import { parseAmountInput, type AmountError, type Paise } from './money';

export interface Role {
  id: number;
  company: string;
  title: string;
  startMonth: MonthKey;
  endMonth: MonthKey | null;
  monthlySalary: Paise;
  note: string | null;
}

export const COMPANY_MAX = 40;
export const TITLE_MAX = 40;
export const ROLE_NOTE_MAX = 140;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonthKey(v: string): v is MonthKey {
  return MONTH_RE.test(v);
}

/** Months from start to end inclusive ("2025-02" → "2025-10" = 9). 0 if end is before start. */
export function monthsInclusive(start: MonthKey, end: MonthKey): number {
  const a = parseMonthKey(start);
  const b = parseMonthKey(end);
  return Math.max(0, (b.y - a.y) * 12 + (b.m - a.m) + 1);
}

export function roleMonths(r: Pick<Role, 'startMonth' | 'endMonth'>, nowMonth: MonthKey): number {
  return monthsInclusive(r.startMonth, r.endMonth ?? nowMonth);
}

/** "1 yr 2 mos", "2 yrs", "9 mos", "1 mo" (design `dur()`). */
export function durationLabel(months: number): string {
  if (months <= 0) return '0 mos';
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} yr${y > 1 ? 's' : ''}` : '', m ? `${m} mo${m > 1 ? 's' : ''}` : '']
    .filter(Boolean)
    .join(' ');
}

/** Total experience: the sum of every role's months (roles never overlap). */
export function totalExperience(roles: readonly Role[], nowMonth: MonthKey): number {
  return roles.reduce((s, r) => s + roleMonths(r, nowMonth), 0);
}

export function currentRole(roles: readonly Role[]): Role | null {
  return roles.find((r) => r.endMonth === null) ?? null;
}

/** Whole-percent change from `from` to `to`; null when `from` is 0. */
export function pctChange(from: Paise, to: Paise): number | null {
  if (from <= 0) return null;
  return Math.round((to / from - 1) * 100);
}

/** Newest first: current role, then by start month descending. */
export function sortRoles(roles: readonly Role[]): Role[] {
  return [...roles].sort(
    (a, b) =>
      (a.endMonth === null ? 0 : 1) - (b.endMonth === null ? 0 : 1) ||
      b.startMonth.localeCompare(a.startMonth) ||
      b.id - a.id,
  );
}

/** Salary growth since the first role (shown with 2 or more roles). */
export function salaryGrowth(roles: readonly Role[]): { pct: number; since: MonthKey } | null {
  if (roles.length < 2) return null;
  const sorted = sortRoles(roles);
  const cur = sorted[0]!;
  const first = sorted[sorted.length - 1]!;
  const pct = pctChange(first.monthlySalary, cur.monthlySalary);
  return pct === null ? null : { pct, since: first.startMonth };
}

export function prevMonth(m: MonthKey): MonthKey {
  const p = parseMonthKey(m);
  const q = addMonthsYM(p.y, p.m, -1);
  return toMonthKey(q.y, q.m);
}

/* ---------------- 7B · Add role ---------------- */

export type RoleKind = 'promo' | 'move';

export interface RoleForm {
  kind: RoleKind;
  company: string;
  title: string;
  salary: string;
  startMonth: MonthKey | null;
  note: string;
}

export type RoleError = AmountError | 'company' | 'title' | 'start' | 'startBefore' | 'future';

export interface ValidRole {
  company: string;
  title: string;
  startMonth: MonthKey;
  monthlySalary: Paise;
  note: string | null;
  /** The current role's new end month, or null when there is no current role. */
  closeCurrentAt: MonthKey | null;
}

const clean = (s: string, max: number) => s.trim().replace(/\s+/g, ' ').slice(0, max);

export function validateRole(
  f: RoleForm,
  current: Role | null,
  nowMonth: MonthKey,
):
  | { ok: true; value: ValidRole }
  | { ok: false; errors: Partial<Record<'company' | 'title' | 'salary' | 'start', RoleError>> } {
  const errors: Partial<Record<'company' | 'title' | 'salary' | 'start', RoleError>> = {};
  const company = clean(f.company, COMPANY_MAX);
  const title = clean(f.title, TITLE_MAX);
  if (!company) errors.company = 'company';
  if (!title) errors.title = 'title';
  const amt = parseAmountInput(f.salary);
  if (!amt.ok) errors.salary = amt.error;
  if (!f.startMonth || !isMonthKey(f.startMonth)) errors.start = 'start';
  else if (f.startMonth > nowMonth) errors.start = 'future';
  else if (current && f.startMonth <= current.startMonth) errors.start = 'startBefore';
  if (Object.keys(errors).length > 0 || !amt.ok || !f.startMonth) return { ok: false, errors };
  return {
    ok: true,
    value: {
      company,
      title,
      startMonth: f.startMonth,
      monthlySalary: amt.paise,
      note: clean(f.note, ROLE_NOTE_MAX) || null,
      closeCurrentAt: current ? prevMonth(f.startMonth) : null,
    },
  };
}

/** Start-month choices: this month back `n` months, newest first. */
export function startMonthOptions(nowMonth: MonthKey, n = 36): MonthKey[] {
  const p = parseMonthKey(nowMonth);
  return Array.from({ length: n }, (_, i) => {
    const q = addMonthsYM(p.y, p.m, -i);
    return toMonthKey(q.y, q.m);
  });
}

/** "Balaji K" → "BK"; empty → "". */
export function monogram(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!)
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export const NAME_MAX = 40;
export function cleanName(name: string): string {
  return clean(name, NAME_MAX);
}
