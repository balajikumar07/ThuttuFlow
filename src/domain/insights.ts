/**
 * Home insight line (brief Screen 2): one comparison with the previous month, shown only
 * if the previous month has spending.
 */
import type { Paise } from './money';

export interface CategorySpend {
  categoryId: number;
  name: string;
  paise: Paise;
}

export interface Insight {
  name: string;
  /** Whole percent, always positive. */
  percent: number;
  direction: 'less' | 'more';
}

/**
 * Picks this month's biggest category that also had spending last month and changed by at
 * least 5%. Null when last month had no spending or nothing changed enough.
 */
export function spendingInsight(
  thisMonth: readonly CategorySpend[],
  lastMonth: readonly CategorySpend[],
): Insight | null {
  const prev = new Map(lastMonth.map((c) => [c.categoryId, c.paise]));
  const prevTotal = lastMonth.reduce((s, c) => s + c.paise, 0);
  if (prevTotal <= 0) return null;
  const ranked = [...thisMonth].sort((a, b) => b.paise - a.paise);
  for (const c of ranked) {
    const before = prev.get(c.categoryId) ?? 0;
    if (before <= 0 || c.paise <= 0) continue;
    const change = Math.round(((c.paise - before) / before) * 100);
    if (Math.abs(change) < 5) continue;
    return { name: c.name, percent: Math.abs(change), direction: change < 0 ? 'less' : 'more' };
  }
  return null;
}

/** Share of the total as a whole percent; the rounding never shows 0% for a real amount. */
export function percentOf(part: Paise, total: Paise): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.max(1, Math.round((part / total) * 100));
}

/** Initials for the avatar: "Balaji Kumar" → "BK", "" → "". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}
