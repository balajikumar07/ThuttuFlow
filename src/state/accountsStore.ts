import { create } from 'zustand';

/** Home → Accounts: "Add card" opens the 6B sheet on arrival. */
interface AccountsUiState {
  pendingAdd: 'bank' | 'card' | null;
  requestAdd: (type: 'bank' | 'card') => void;
  consume: () => void;
}

export const useAccountsUi = create<AccountsUiState>((set) => ({
  pendingAdd: null,
  requestAdd: (pendingAdd) => set({ pendingAdd }),
  consume: () => set({ pendingAdd: null }),
}));
