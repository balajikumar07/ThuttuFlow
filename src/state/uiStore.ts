import { create } from 'zustand';

import type { ModeSetting, ThemeName } from '@/theme/tokens';

/**
 * UI-only state. Data (transactions, accounts…) comes from DB queries, never from here.
 * Theme and mode are persisted in the `settings` table by src/db/queries/settings.ts.
 */
export interface UiState {
  theme: ThemeName;
  mode: ModeSetting;
  /** Global privacy mask: hides every amount on every screen. */
  masked: boolean;
  setTheme: (theme: ThemeName) => void;
  setMode: (mode: ModeSetting) => void;
  setMasked: (masked: boolean) => void;
  toggleMasked: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  theme: 'ocean',
  mode: 'system',
  masked: false,
  setTheme: (theme) => set({ theme }),
  setMode: (mode) => set({ mode }),
  setMasked: (masked) => set({ masked }),
  toggleMasked: () => set((s) => ({ masked: !s.masked })),
}));
