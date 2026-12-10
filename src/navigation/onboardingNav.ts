import { router } from 'expo-router';
import { useEffect } from 'react';

import { useDb } from '@/db/DbProvider';
import { setSetting } from '@/db/queries/settings';

import { onboardingRoute } from './entry';

/** Remembers the page, so closing the app mid-way resumes here (brief, Screen 1 acceptance). */
export function useOnboardingStep(step: number): void {
  const { db } = useDb();
  useEffect(() => {
    setSetting(db, 'onboarding_step', step);
  }, [db, step]);
}

export function goToStep(step: number): void {
  router.push(onboardingRoute(step));
}

/** Back one page. After a resume there may be no history, so fall back to the page itself. */
export function backFromStep(step: number): void {
  if (router.canGoBack()) router.back();
  else router.replace(onboardingRoute(step - 1));
}
