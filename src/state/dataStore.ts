import { create } from 'zustand';

/**
 * Bumped after every write (add, edit, delete). Screens read data with sync queries and
 * list `version` in their memo deps, so they refresh right after a change.
 */
interface DataState {
  version: number;
  bump: () => void;
}

export const useDataStore = create<DataState>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));
