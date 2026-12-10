/**
 * Dates. Stored as UTC epoch ms, shown and bucketed in Asia/Kolkata.
 * A "month" is a key "YYYY-MM" in IST. Ranges are [start, end) in UTC ms.
 */
import { TZDate } from '@date-fns/tz';

export const TZ = 'Asia/Kolkata';

export type MonthKey = string; // "YYYY-MM"

export interface YMD {
  y: number;
  /** 1–12 */
  m: number;
  d: number;
}

export interface Range {
  /** inclusive, UTC ms */
  start: number;
  /** exclusive, UTC ms */
  end: number;
}

/** Calendar date of an instant, in IST. */
export function istParts(ts: number): YMD {
  const t = new TZDate(ts, TZ);
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 2, 2026 • 10:30 AM" in IST (design 1D activation note). */
export function formatDateTimeIST(ts: number): string {
  const t = new TZDate(ts, TZ);
  const h24 = t.getHours();
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = String(t.getMinutes()).padStart(2, '0');
  return `${MONTHS[t.getMonth()]} ${t.getDate()}, ${t.getFullYear()} • ${h}:${mm} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** UTC ms of 00:00 IST on y-m-d. Out-of-range days roll over (d = 32 → next month). */
export function istStartOfDay(y: number, m: number, d: number): number {
  return new TZDate(y, m - 1, d, TZ).getTime();
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Day `day` of a month, using the month's last day when the month is shorter (31 → 30 Apr, 28/29 Feb). */
export function clampDay(y: number, m: number, day: number): YMD {
  return { y, m, d: Math.min(Math.max(1, Math.trunc(day)), daysInMonth(y, m)) };
}

export function addMonthsYM(y: number, m: number, n: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (((idx % 12) + 12) % 12) + 1 };
}

export function toMonthKey(y: number, m: number): MonthKey {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

export function parseMonthKey(key: MonthKey): { y: number; m: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  const m = match ? Number(match[2]) : 0;
  if (!match || m < 1 || m > 12) throw new RangeError(`Bad month key "${key}"`);
  return { y: Number(match[1]), m };
}

export function monthKeyOf(ts: number): MonthKey {
  const p = istParts(ts);
  return toMonthKey(p.y, p.m);
}

export function shiftMonth(key: MonthKey, n: number): MonthKey {
  const { y, m } = parseMonthKey(key);
  const r = addMonthsYM(y, m, n);
  return toMonthKey(r.y, r.m);
}

/** The whole IST month as [start, end) in UTC ms. */
export function monthRange(key: MonthKey): Range {
  const { y, m } = parseMonthKey(key);
  const next = addMonthsYM(y, m, 1);
  return { start: istStartOfDay(y, m, 1), end: istStartOfDay(next.y, next.m, 1) };
}

export interface CardCycle extends Range {
  /** The statement (billing) date that closes this cycle. */
  statement: YMD;
  /** The previous statement date (the cycle starts the day after it). */
  previousStatement: YMD;
  /** Payment due date: `dueDay` of the month after the statement. */
  due: YMD;
  /** UTC ms of 00:00 IST on the due date. */
  dueAt: number;
}

/**
 * Credit-card billing cycle that contains `now` (brief §7.6).
 * Unbilled spend = card expenses from the day after the last statement date up to and
 * including the next statement date. Statement days 29–31 use the month's last day in
 * short months. The due date is `dueDay` of the month after the statement.
 */
export function cardCycle(statementDay: number, dueDay: number, now: number): CardCycle {
  if (!isDay(statementDay) || !isDay(dueDay)) {
    throw new RangeError(`Statement and due day must be 1–31 (got ${statementDay}, ${dueDay})`);
  }
  const today = istParts(now);
  const thisMonth = clampDay(today.y, today.m, statementDay);
  let next: YMD;
  if (today.d <= thisMonth.d) {
    next = thisMonth;
  } else {
    const nm = addMonthsYM(today.y, today.m, 1);
    next = clampDay(nm.y, nm.m, statementDay);
  }
  const pm = addMonthsYM(next.y, next.m, -1);
  const prev = clampDay(pm.y, pm.m, statementDay);
  const dm = addMonthsYM(next.y, next.m, 1);
  const due = clampDay(dm.y, dm.m, dueDay);
  return {
    start: istStartOfDay(prev.y, prev.m, prev.d + 1),
    end: istStartOfDay(next.y, next.m, next.d + 1),
    statement: next,
    previousStatement: prev,
    due,
    dueAt: istStartOfDay(due.y, due.m, due.d),
  };
}

function isDay(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 31;
}
