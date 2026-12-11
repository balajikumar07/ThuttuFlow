/**
 * Screen 8 statements (brief §8). Pure: periods, filters, preview figures, CSV and the PDF's HTML.
 * - Income / Spent follow Home: transfers, card bills and borrowed money never count.
 * - Borrowed settlements are listed in their own section, never as spending or income.
 * - Exports are the user's own file: amounts are never masked inside them (the preview is).
 * - CSV cells that start with = + - @ are prefixed with ' so a spreadsheet can't run them.
 */
import { TZDate } from '@date-fns/tz';

import {
  daysInMonth,
  istParts,
  istStartOfDay,
  monthKeyOf,
  monthLabel,
  monthRange,
  parseMonthKey,
  toMonthKey,
  TZ,
  type MonthKey,
  type Range,
  type YMD,
} from './dates';
import { monthSummary, spendByCategory, type MonthSummary } from './home';
import { accountShort, kindLabel, rowTitle, type LedgerRow } from './ledger';
import { formatINR, type Paise } from './money';

export type ReportMode = 'month' | 'year' | 'custom';
export type ReportFormat = 'csv' | 'pdf';

export interface ReportPeriod {
  mode: ReportMode;
  month: MonthKey;
  year: number;
  from: YMD;
  to: YMD;
}

export interface Settlement {
  id: number;
  paidOn: number;
  person: string;
  direction: 'borrowed' | 'lent';
  amount: Paise;
  method: 'cash' | 'bank';
  note: string | null;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number) => String(n).padStart(2, '0');

export function ymdKey(d: YMD): number {
  return d.y * 10000 + d.m * 100 + d.d;
}

export function compareYmd(a: YMD, b: YMD): number {
  return ymdKey(a) - ymdKey(b);
}

/** Default: this month; custom range = 1st of this month → today. */
export function defaultPeriod(now: number): ReportPeriod {
  const p = istParts(now);
  return {
    mode: 'month',
    month: monthKeyOf(now),
    year: p.y,
    from: { y: p.y, m: p.m, d: 1 },
    to: p,
  };
}

/** [start, end) in UTC ms for the period. Custom ranges include both days. */
export function periodRange(p: ReportPeriod): Range {
  if (p.mode === 'month') return monthRange(p.month);
  if (p.mode === 'year') return { start: istStartOfDay(p.year, 1, 1), end: istStartOfDay(p.year + 1, 1, 1) };
  const [a, b] = compareYmd(p.from, p.to) <= 0 ? [p.from, p.to] : [p.to, p.from];
  return { start: istStartOfDay(a.y, a.m, a.d), end: istStartOfDay(b.y, b.m, b.d + 1) };
}

export function dayCount(from: YMD, to: YMD): number {
  const a = Date.UTC(from.y, from.m - 1, from.d);
  const b = Date.UTC(to.y, to.m - 1, to.d);
  return Math.abs(Math.round((b - a) / 86_400_000)) + 1;
}

/** "01 Dec 2026". */
export function ymdLabel(d: YMD): string {
  return `${pad2(d.d)} ${MON[d.m - 1]} ${d.y}`;
}

/** "Dec 2026" · "Year 2026" · "01 – 04 Dec 2026" · "28 Nov – 04 Dec 2026". */
export function periodLabel(p: ReportPeriod): string {
  if (p.mode === 'month') return monthLabel(p.month);
  if (p.mode === 'year') return `Year ${p.year}`;
  const [a, b] = compareYmd(p.from, p.to) <= 0 ? [p.from, p.to] : [p.to, p.from];
  if (a.y !== b.y) return `${ymdLabel(a)} – ${ymdLabel(b)}`;
  if (a.m !== b.m) return `${pad2(a.d)} ${MON[a.m - 1]} – ${ymdLabel(b)}`;
  return `${pad2(a.d)} – ${ymdLabel(b)}`;
}

/** File-name part: "Dec-2026" · "2026" · "01Dec-04Dec-2026" · "28Dec2025-04Jan2026". */
export function periodFileTag(p: ReportPeriod): string {
  if (p.mode === 'month') {
    const { y, m } = parseMonthKey(p.month);
    return `${MON[m - 1]}-${y}`;
  }
  if (p.mode === 'year') return String(p.year);
  const [a, b] = compareYmd(p.from, p.to) <= 0 ? [p.from, p.to] : [p.to, p.from];
  if (a.y === b.y) return `${pad2(a.d)}${MON[a.m - 1]}-${pad2(b.d)}${MON[b.m - 1]}-${a.y}`;
  return `${pad2(a.d)}${MON[a.m - 1]}${a.y}-${pad2(b.d)}${MON[b.m - 1]}${b.y}`;
}

export function statementName(p: ReportPeriod, fmt: ReportFormat): string {
  return `ThuttuFlow_Statement_${periodFileTag(p)}.${fmt}`;
}

/** "ThuttuFlow-backup-04Dec2026.thuttu". */
export function backupName(now: number): string {
  const d = istParts(now);
  return `ThuttuFlow-backup-${pad2(d.d)}${MON[d.m - 1]}${d.y}.thuttu`;
}

/** The 12 months of `year`, newest first; months after `now` are disabled. */
export function monthChoices(year: number, now: number): { key: MonthKey; label: string; disabled: boolean }[] {
  const cur = monthKeyOf(now);
  const out: { key: MonthKey; label: string; disabled: boolean }[] = [];
  for (let m = 12; m >= 1; m--) {
    const key = toMonthKey(year, m);
    out.push({ key, label: monthLabel(key), disabled: key > cur });
  }
  return out;
}

/**
 * Years to offer: the year before data starts (shown disabled, "Before tracking") up to this year.
 * `firstTs` is the earlier of the activation time and the oldest transaction.
 */
export function yearChoices(firstTs: number | null, now: number): { year: number; before: boolean }[] {
  const nowY = istParts(now).y;
  const firstY = firstTs === null ? nowY : Math.min(nowY, istParts(firstTs).y);
  const out: { year: number; before: boolean }[] = [];
  for (let y = nowY; y >= firstY - 1; y--) out.push({ year: y, before: y < firstY });
  return out;
}

/** Calendar cells for a month, Monday first: leading nulls, then 1…n. */
export function calendarCells(y: number, m: number): (number | null)[] {
  const dow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
  const lead = (dow + 6) % 7;
  return [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1)];
}


/** Rows touching any selected account (either side of a transfer). */
export function filterByAccounts(rows: readonly LedgerRow[], selected: ReadonlySet<number>, all: boolean): LedgerRow[] {
  return rows.filter(
    (r) =>
      (r.account !== null && selected.has(r.account.id)) ||
      (r.toAccount !== null && selected.has(r.toAccount.id)) ||
      (all && r.account === null),
  );
}

export function sortRows(rows: readonly LedgerRow[], desc: boolean): LedgerRow[] {
  const s = [...rows].sort((a, b) => a.occurredAt - b.occurredAt || a.id - b.id);
  return desc ? s.reverse() : s;
}

export interface ReportPreview {
  /** Transactions plus borrowed settlements when included. */
  count: number;
  settlements: number;
  summary: MonthSummary;
}

export function preview(rows: readonly LedgerRow[], settlements: readonly Settlement[]): ReportPreview {
  return {
    count: rows.length + settlements.length,
    settlements: settlements.length,
    summary: monthSummary(rows),
  };
}

/* ---------------- CSV ---------------- */

export const CSV_HEADER = [
  'Date',
  'Time',
  'Description',
  'Account',
  'Category',
  'Type',
  'Mode',
  'UPI app',
  'Debit',
  'Credit',
  'Note',
  'Reference',
] as const;

/** Quote when needed; neutralise spreadsheet formulas. */
export function csvCell(v: string | number | null | undefined): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 124050 → "1240.50" (no ₹, no grouping: spreadsheets read it as a number). */
export function plainAmount(p: Paise): string {
  const neg = p < 0;
  const a = Math.abs(Math.trunc(p));
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${pad2(a % 100)}`;
}

/** "2026-12-04" and "14:05" in IST. */
export function isoDateTime(ts: number): { date: string; time: string } {
  const t = new TZDate(ts, TZ);
  return {
    date: `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`,
    time: `${pad2(t.getHours())}:${pad2(t.getMinutes())}`,
  };
}

function accountCell(r: LedgerRow): string {
  const from = accountShort(r.account);
  return r.kind === 'transfer' && r.toAccount ? `${from} → ${accountShort(r.toAccount)}` : from;
}

export function buildCsv(
  rows: readonly LedgerRow[],
  settlements: readonly Settlement[],
  title: string,
): string {
  const lines: string[] = [CSV_HEADER.join(',')];
  for (const r of rows) {
    const { date, time } = isoDateTime(r.occurredAt);
    const credit = r.kind === 'income';
    lines.push(
      [
        date,
        time,
        rowTitle(r),
        accountCell(r),
        r.kind === 'transfer' ? '' : (r.category?.name ?? ''),
        kindLabel(r),
        r.mode ?? '',
        r.upiApp ?? '',
        credit ? '' : plainAmount(r.amount),
        credit ? plainAmount(r.amount) : '',
        r.note ?? '',
        r.ref ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  const s = monthSummary(rows);
  lines.push('');
  lines.push([csvCell(title), '', '', '', '', 'Total income', '', '', '', plainAmount(s.income)].join(','));
  lines.push(['', '', '', '', '', 'Total spent', '', '', plainAmount(s.spent), ''].join(','));
  lines.push(csvCell('Transfers, card bills and borrowed money are not counted as income or spending.'));
  if (settlements.length) {
    lines.push('');
    lines.push(csvCell('Borrowed settlements (listed separately, never spending or income)'));
    lines.push(['Date', 'Person', 'Direction', 'Amount', 'Method', 'Note'].join(','));
    for (const x of settlements) {
      lines.push(
        [
          isoDateTime(x.paidOn).date,
          x.person,
          x.direction === 'borrowed' ? 'I repaid' : 'Repaid to me',
          plainAmount(x.amount),
          x.method === 'cash' ? 'Cash' : 'Bank',
          x.note ?? '',
        ]
          .map(csvCell)
          .join(','),
      );
    }
  }
  // UTF-8 BOM so Excel opens ₹ and names correctly.
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** Rough PDF size for the preview line (KB), as in the design. */
export function approxPdfKb(count: number): number {
  return Math.round(120 + count * 1.2);
}

export function approxKb(bytes: number): number {
  return Math.max(1, Math.round(bytes / 1024));
}

/* ---------------- PDF (HTML for expo-print) ---------------- */

export interface PrintPalette {
  ink: string;
  sub: string;
  muted: string;
  border: string;
  subtle: string;
  brand: string;
  inc: string;
  exp: string;
  chart: readonly string[];
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function donutSvg(slices: { paise: Paise; color: string }[], empty: string): string {
  const total = slices.reduce((s, x) => s + x.paise, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  if (total <= 0) {
    return `<svg width="140" height="140" viewBox="0 0 140 140"><circle cx="70" cy="70" r="${R}" fill="none" stroke="${empty}" stroke-width="20"/></svg>`;
  }
  let off = 0;
  const arcs = slices
    .map((x) => {
      const f = x.paise / total;
      const a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.color}" stroke-width="20" stroke-dasharray="${(f * C).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off * C).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
      off += f;
      return a;
    })
    .join('');
  return `<svg width="140" height="140" viewBox="0 0 140 140">${arcs}</svg>`;
}

export interface StatementInput {
  period: string;
  accounts: string;
  generatedAt: number;
  rows: readonly LedgerRow[];
  settlements: readonly Settlement[];
}

export function statementHtml(d: StatementInput, pal: PrintPalette): string {
  const s = monthSummary(d.rows);
  const cats = spendByCategory(d.rows, 'all');
  const top = cats.slice(0, 6);
  const rest = cats.slice(6).reduce((n, c) => n + c.paise, 0);
  const slices = top.map((c, i) => ({ name: c.name, paise: c.paise, color: pal.chart[i % pal.chart.length]! }));
  if (rest > 0) slices.push({ name: 'Others', paise: rest, color: pal.chart[6 % pal.chart.length]! });
  const pct = (p: number) => (s.spent > 0 ? `${Math.round((p / s.spent) * 100)}%` : '');
  const e = escapeHtml;
  const gen = new TZDate(d.generatedAt, TZ);
  const genLabel = `${pad2(gen.getDate())} ${MON[gen.getMonth()]} ${gen.getFullYear()}, ${pad2(gen.getHours())}:${pad2(gen.getMinutes())} IST`;

  const rowsHtml = d.rows
    .map((r) => {
      const { date } = isoDateTime(r.occurredAt);
      const inc = r.kind === 'income';
      const xfer = r.kind === 'transfer';
      const amt = formatINR(r.amount, { sign: xfer ? 'none' : inc ? 'plus' : 'minus' });
      return `<tr><td>${e(date)}</td><td>${e(rowTitle(r))}</td><td>${e(accountCell(r))}</td><td>${e(xfer ? '' : (r.category?.name ?? ''))}</td><td>${e(kindLabel(r))}</td><td class="num" style="color:${xfer ? pal.sub : inc ? pal.inc : pal.exp}">${e(amt)}</td></tr>`;
    })
    .join('');

  const settleHtml = d.settlements.length
    ? `<h2>Borrowed settlements</h2><p class="muted">Listed separately — never counted as spending or income.</p>
<table><thead><tr><th>Date</th><th>Person</th><th>Direction</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>${d.settlements
        .map(
          (x) =>
            `<tr><td>${e(isoDateTime(x.paidOn).date)}</td><td>${e(x.person)}</td><td>${x.direction === 'borrowed' ? 'I repaid' : 'Repaid to me'}</td><td>${x.method === 'cash' ? 'Cash' : 'Bank'}</td><td class="num">${e(formatINR(x.amount))}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@page { margin: 18mm 14mm; }
body { font-family: -apple-system, Roboto, 'Segoe UI', sans-serif; color: ${pal.ink}; font-size: 11px; }
h1 { font-size: 20px; margin: 0; color: ${pal.brand}; }
h2 { font-size: 14px; margin: 22px 0 6px; }
.muted { color: ${pal.sub}; margin: 2px 0; }
.kpis { display: flex; gap: 10px; margin: 16px 0; }
.kpi { flex: 1; border: 1px solid ${pal.border}; border-radius: 10px; padding: 10px 12px; }
.kpi b { display: block; font-size: 15px; margin-top: 2px; }
.pie { display: flex; gap: 18px; align-items: center; }
.leg td { padding: 3px 8px 3px 0; border: none; }
.dot { display: inline-block; width: 9px; height: 9px; border-radius: 5px; margin-right: 6px; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; background: ${pal.subtle}; color: ${pal.sub}; font-weight: 600; padding: 6px; }
td { padding: 6px; border-bottom: 1px solid ${pal.border}; vertical-align: top; }
.num { text-align: right; white-space: nowrap; }
footer { margin-top: 24px; color: ${pal.muted}; font-size: 10px; text-align: center; }
</style></head><body>
<h1>Thuttu Flow · Statement</h1>
<p class="muted">${e(d.period)} · ${e(d.accounts)}</p>
<p class="muted">Generated on device by Thuttu Flow · ${e(genLabel)}</p>
<div class="kpis">
<div class="kpi">Income<b style="color:${pal.inc}">${e(formatINR(s.income, { sign: 'plus' }))}</b></div>
<div class="kpi">Spent<b style="color:${pal.exp}">${e(formatINR(s.spent, { sign: 'minus' }))}</b></div>
<div class="kpi">Net<b>${e(formatINR(s.net, { sign: 'auto' }))}</b></div>
<div class="kpi">Transactions<b>${d.rows.length}</b></div>
</div>
<h2>Spending by category</h2>
${
  slices.length
    ? `<div class="pie">${donutSvg(slices, pal.border)}<table class="leg">${slices
        .map(
          (x) =>
            `<tr><td><span class="dot" style="background:${x.color}"></span>${e(x.name)}</td><td class="num">${e(formatINR(x.paise))}</td><td class="num muted">${pct(x.paise)}</td></tr>`,
        )
        .join('')}</table></div>`
    : '<p class="muted">No spending in this period.</p>'
}
<h2>Transactions</h2>
<p class="muted">Transfers and card bills are shown but never counted as income or spending.</p>
<table><thead><tr><th>Date</th><th>Description</th><th>Account</th><th>Category</th><th>Type</th><th class="num">Amount</th></tr></thead>
<tbody>${rowsHtml || `<tr><td colspan="6" class="muted">No transactions.</td></tr>`}</tbody></table>
${settleHtml}
<footer>Generated on device by Thuttu Flow. Nothing was uploaded.</footer>
</body></html>`;
}

/* ---------------- Backup password ---------------- */

export const BACKUP_PW_MIN = 8;

export interface PwStrength {
  /** 0 = too short, 1 weak … 4 very strong. */
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
}

export function passwordStrength(pw: string): PwStrength {
  if (pw.length < BACKUP_PW_MIN) return { level: 0, label: 'Too short' };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let level = 1;
  if (pw.length >= 12) level++;
  if (classes >= 3) level++;
  if (pw.length >= 16 || classes === 4) level++;
  const l = Math.min(4, level) as PwStrength['level'];
  return { level: l, label: ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong'][l]! };
}

/* ---------------- 2D Home backup reminder ---------------- */

export const BACKUP_NUDGE_DAYS = 30;
export const SNOOZE_LATER_DAYS = 7;
export const SNOOZE_DISMISS_DAYS = 30;
const DAY_MS = 86_400_000;

/**
 * Show the reminder when there is data to lose and the last backup is 30+ days old (or there
 * was never one), unless the user snoozed it. Returns the age in days (null = never).
 */
export function backupNudge(
  s: { last_backup_ts: number | null; backup_snooze_until: number | null },
  txCount: number,
  now: number,
): { show: boolean; days: number | null } {
  const days = s.last_backup_ts === null ? null : Math.floor((now - s.last_backup_ts) / DAY_MS);
  if (txCount === 0) return { show: false, days };
  if (s.backup_snooze_until !== null && now < s.backup_snooze_until) return { show: false, days };
  return { show: days === null || days >= BACKUP_NUDGE_DAYS, days };
}

export function snoozeUntil(now: number, days: number): number {
  return now + days * DAY_MS;
}
