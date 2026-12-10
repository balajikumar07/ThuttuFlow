/**
 * Where the app starts, and when a Welcome swipe counts (brief, Screens W and 1).
 */
import type { Settings } from '@/db/settingsKeys';

export const ONBOARDING_ROUTES = [
  '/onboarding/privacy',
  '/onboarding/security',
  '/onboarding/accounts',
  '/onboarding/tracking',
] as const;
export type OnboardingRoute = (typeof ONBOARDING_ROUTES)[number];

export type EntryRoute = '/welcome' | '/start' | OnboardingRoute;

/**
 * - Finished onboarding → the app (never Welcome again).
 * - Not started (step 1) → Welcome.
 * - Closed mid-way → straight back to the same onboarding page.
 */
export function entryRoute(s: Pick<Settings, 'onboarded' | 'onboarding_step'>): EntryRoute {
  if (s.onboarded) return '/start';
  if (s.onboarding_step <= 1) return '/welcome';
  return onboardingRoute(s.onboarding_step);
}

export function onboardingRoute(step: number): OnboardingRoute {
  const i = Math.min(ONBOARDING_ROUTES.length, Math.max(1, Math.trunc(step))) - 1;
  return ONBOARDING_ROUTES[i] ?? ONBOARDING_ROUTES[0];
}

/** How far up (points) or how fast up (points/second) a swipe must go to start. */
export const SWIPE_DISTANCE = 60;
export const SWIPE_VELOCITY = 500;

/** Negative values mean upwards. A short but fast flick counts, as does a slow long drag. */
export function isSwipeUp(translationY: number, velocityY: number): boolean {
  return translationY <= -SWIPE_DISTANCE || (translationY < -10 && velocityY <= -SWIPE_VELOCITY);
}
