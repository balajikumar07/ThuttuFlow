import {
  addMonthsYM,
  cardCycle,
  clampDay,
  daysInMonth,
  istParts,
  istStartOfDay,
  monthKeyOf,
  monthRange,
  parseMonthKey,
  shiftMonth,
} from '@/domain/dates';

/** Build an instant from an IST wall-clock time (IST = UTC+5:30, no DST). */
const ist = (y: number, m: number, d: number, hh = 12, mm = 0) =>
  Date.UTC(y, m - 1, d, hh, mm) - 330 * 60 * 1000;

describe('IST basics', () => {
  it('00:00 IST is 18:30 UTC the day before', () => {
    expect(new Date(istStartOfDay(2026, 12, 1)).toISOString()).toBe('2026-11-30T18:30:00.000Z');
  });

  it('a late-night UTC time is already the next day in IST', () => {
    // 2026-11-30 20:00 UTC = 2026-12-01 01:30 IST
    expect(istParts(Date.UTC(2026, 10, 30, 20, 0))).toEqual({ y: 2026, m: 12, d: 1 });
    expect(monthKeyOf(Date.UTC(2026, 10, 30, 20, 0))).toBe('2026-12');
  });

  it('daysInMonth handles leap years', () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it('clampDay uses the last day in short months', () => {
    expect(clampDay(2026, 2, 31)).toEqual({ y: 2026, m: 2, d: 28 });
    expect(clampDay(2028, 2, 30)).toEqual({ y: 2028, m: 2, d: 29 });
    expect(clampDay(2026, 4, 31)).toEqual({ y: 2026, m: 4, d: 30 });
    expect(clampDay(2026, 5, 31)).toEqual({ y: 2026, m: 5, d: 31 });
  });
});

describe('months', () => {
  it('addMonthsYM crosses years both ways', () => {
    expect(addMonthsYM(2026, 12, 1)).toEqual({ y: 2027, m: 1 });
    expect(addMonthsYM(2026, 1, -1)).toEqual({ y: 2025, m: 12 });
    expect(addMonthsYM(2026, 6, -18)).toEqual({ y: 2024, m: 12 });
  });

  it('shiftMonth / parseMonthKey', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(() => parseMonthKey('2026-13')).toThrow();
    expect(() => parseMonthKey('2026-1')).toThrow();
  });

  it('monthRange covers the IST month exactly, end exclusive', () => {
    const r = monthRange('2026-12');
    expect(r.start).toBe(istStartOfDay(2026, 12, 1));
    expect(r.end).toBe(istStartOfDay(2027, 1, 1));
    expect(ist(2026, 12, 1, 0, 0)).toBe(r.start);
    expect(ist(2026, 12, 31, 23, 59)).toBeLessThan(r.end);
    expect(ist(2027, 1, 1, 0, 0)).toBe(r.end);
  });
});

describe('cardCycle (brief §7.6)', () => {
  it('statement 15, due 5: mid-cycle', () => {
    const c = cardCycle(15, 5, ist(2026, 12, 2));
    expect(c.previousStatement).toEqual({ y: 2026, m: 11, d: 15 });
    expect(c.statement).toEqual({ y: 2026, m: 12, d: 15 });
    expect(c.start).toBe(istStartOfDay(2026, 11, 16));
    expect(c.end).toBe(istStartOfDay(2026, 12, 16));
    expect(c.due).toEqual({ y: 2027, m: 1, d: 5 });
    expect(c.dueAt).toBe(istStartOfDay(2027, 1, 5));
  });

  it('a swipe on the statement day belongs to that statement', () => {
    const c = cardCycle(15, 5, ist(2026, 12, 15, 22, 0));
    expect(c.statement).toEqual({ y: 2026, m: 12, d: 15 });
    expect(ist(2026, 12, 15, 22, 0)).toBeLessThan(c.end);
  });

  it('the day after the statement starts a new cycle', () => {
    const c = cardCycle(15, 5, ist(2026, 12, 16, 0, 1));
    expect(c.statement).toEqual({ y: 2027, m: 1, d: 15 });
    expect(c.start).toBe(istStartOfDay(2026, 12, 16));
  });

  it('statement day 31 in February uses the 28th, and starts after 31 Jan', () => {
    const c = cardCycle(31, 20, ist(2026, 2, 10));
    expect(c.previousStatement).toEqual({ y: 2026, m: 1, d: 31 });
    expect(c.statement).toEqual({ y: 2026, m: 2, d: 28 });
    expect(c.start).toBe(istStartOfDay(2026, 2, 1));
    expect(c.end).toBe(istStartOfDay(2026, 3, 1));
    expect(c.due).toEqual({ y: 2026, m: 3, d: 20 });
  });

  it('statement day 31 in March: previous is 28 Feb, so the cycle starts 1 Mar', () => {
    const c = cardCycle(31, 20, ist(2026, 3, 5));
    expect(c.previousStatement).toEqual({ y: 2026, m: 2, d: 28 });
    expect(c.start).toBe(istStartOfDay(2026, 3, 1));
    expect(c.statement).toEqual({ y: 2026, m: 3, d: 31 });
  });

  it('statement 30 on 1 March (leap year): previous is 29 Feb', () => {
    const c = cardCycle(30, 10, ist(2028, 3, 1));
    expect(c.previousStatement).toEqual({ y: 2028, m: 2, d: 29 });
    expect(c.start).toBe(istStartOfDay(2028, 3, 1));
    expect(c.statement).toEqual({ y: 2028, m: 3, d: 30 });
  });

  it('due day 31 in a 30-day month clamps', () => {
    const c = cardCycle(5, 31, ist(2026, 3, 2));
    expect(c.statement).toEqual({ y: 2026, m: 3, d: 5 });
    expect(c.due).toEqual({ y: 2026, m: 4, d: 30 });
  });

  it('crosses the year end', () => {
    const c = cardCycle(20, 10, ist(2026, 12, 25));
    expect(c.statement).toEqual({ y: 2027, m: 1, d: 20 });
    expect(c.previousStatement).toEqual({ y: 2026, m: 12, d: 20 });
    expect(c.due).toEqual({ y: 2027, m: 2, d: 10 });
  });

  it('consecutive cycles touch with no gap or overlap', () => {
    for (const day of [1, 15, 28, 29, 30, 31]) {
      let now = ist(2026, 1, 1);
      for (let i = 0; i < 14; i++) {
        const c = cardCycle(day, 5, now);
        const next = cardCycle(day, 5, c.end);
        expect(next.start).toBe(c.end);
        expect(c.end).toBeGreaterThan(c.start);
        now = c.end;
      }
    }
  });

  it('rejects invalid days', () => {
    expect(() => cardCycle(0, 5, Date.now())).toThrow();
    expect(() => cardCycle(15, 32, Date.now())).toThrow();
    expect(() => cardCycle(1.5, 5, Date.now())).toThrow();
  });
});
