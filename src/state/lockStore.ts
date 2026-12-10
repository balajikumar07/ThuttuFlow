import { create } from 'zustand';

/**
 * App lock (Screen 0). Starts locked on every cold start. `backgroundedAt` is when the app
 * left the screen, for the auto-lock timer.
 */
interface LockState {
  locked: boolean;
  backgroundedAt: number | null;
  /** A system prompt (fingerprint / phone lock) is open: leaving the app for it must not lock. */
  authBusy: boolean;
  /** True while the tabbed app is mounted. Sheets hide only then (onboarding sheets never lock). */
  armed: boolean;
  setArmed: (armed: boolean) => void;
  setAuthBusy: (busy: boolean) => void;
  lock: () => void;
  unlock: () => void;
  setBackgroundedAt: (ts: number | null) => void;
}

export const useLockStore = create<LockState>((set) => ({
  locked: true,
  backgroundedAt: null,
  authBusy: false,
  armed: false,
  setArmed: (armed) => set({ armed }),
  setAuthBusy: (authBusy) => set({ authBusy }),
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false, backgroundedAt: null }),
  setBackgroundedAt: (backgroundedAt) => set({ backgroundedAt }),
}));
