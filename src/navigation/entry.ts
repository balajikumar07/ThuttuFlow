/**
 * Where the app starts, and when a Welcome swipe counts (brief, Screen W).
 */
import type { Settings } from '@/db/settingsKeys';

export type EntryRoute = '/welcome' | '/start';

/** Welcome is shown only until onboarding is finished (`onboarded = true`). */
export function entryRoute(s: Pick<Settings, 'onboarded'>): EntryRoute {
  return s.onboarded ? '/start' : '/welcome';
}

/** How far up (points) or how fast up (points/second) a swipe must go to start. */
export const SWIPE_DISTANCE = 60;
export const SWIPE_VELOCITY = 500;

/** Negative values mean upwards. A short but fast flick counts, as does a slow long drag. */
export function isSwipeUp(translationY: number, velocityY: number): boolean {
  return translationY <= -SWIPE_DISTANCE || (translationY < -10 && velocityY <= -SWIPE_VELOCITY);
}
