import { create } from 'zustand';

import { monthKeyOf, type MonthKey } from '@/domain/dates';
import { NO_FILTER, type LedgerFilter } from '@/domain/ledger';

/** Ledger view state. Lives outside the screen so Home can open the Ledger pre-filtered. */
interface LedgerViewState {
  month: MonthKey;
  filter: LedgerFilter;
  order: 'asc' | 'desc';
  setMonth: (m: MonthKey) => void;
  setFilter: (f: Partial<LedgerFilter>) => void;
  clear: () => void;
  toggleOrder: () => void;
  /** Home → Ledger: month plus a fresh filter. */
  open: (month: MonthKey, f?: Partial<LedgerFilter>) => void;
}

export const useLedgerStore = create<LedgerViewState>((set) => ({
  month: monthKeyOf(Date.now()),
  filter: NO_FILTER,
  order: 'asc',
  setMonth: (month) => set({ month }),
  setFilter: (f) => set((s) => ({ filter: { ...s.filter, ...f } })),
  clear: () => set({ filter: NO_FILTER }),
  toggleOrder: () => set((s) => ({ order: s.order === 'asc' ? 'desc' : 'asc' })),
  open: (month, f) => set({ month, filter: { ...NO_FILTER, ...f } }),
}));
