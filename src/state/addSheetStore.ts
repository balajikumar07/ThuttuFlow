import { create } from 'zustand';

import type { AddTab } from '@/domain/addEntry';

/** Global Add entry sheet (Screen 4): opened by the + button and Home quick actions. */
interface AddSheetState {
  open: boolean;
  tab: AddTab;
  /** Preselect "Paid via: Cash" (Home → Cash spend). */
  cash: boolean;
  /** Preselect a category / extra-money source (Ledger smart search: "Add an entry here"). */
  categoryId: number | null;
  /** Bumped on every open so the sheet resets its form. */
  session: number;
  show: (tab?: AddTab, opts?: { cash?: boolean; categoryId?: number | null }) => void;
  hide: () => void;
}

export const useAddSheet = create<AddSheetState>((set) => ({
  open: false,
  tab: 'exp',
  cash: false,
  categoryId: null,
  session: 0,
  show: (tab = 'exp', opts) =>
    set((s) => ({
      open: true,
      tab,
      cash: !!opts?.cash,
      categoryId: opts?.categoryId ?? null,
      session: s.session + 1,
    })),
  hide: () => set({ open: false }),
}));
