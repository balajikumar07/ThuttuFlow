import { create } from 'zustand';

import type { AddTab } from '@/domain/addEntry';

/** Global Add entry sheet (Screen 4): opened by the + button and Home quick actions. */
interface AddSheetState {
  open: boolean;
  tab: AddTab;
  /** Preselect "Paid via: Cash" (Home → Cash spend). */
  cash: boolean;
  /** Bumped on every open so the sheet resets its form. */
  session: number;
  show: (tab?: AddTab, opts?: { cash?: boolean }) => void;
  hide: () => void;
}

export const useAddSheet = create<AddSheetState>((set) => ({
  open: false,
  tab: 'exp',
  cash: false,
  session: 0,
  show: (tab = 'exp', opts) =>
    set((s) => ({ open: true, tab, cash: !!opts?.cash, session: s.session + 1 })),
  hide: () => set({ open: false }),
}));
