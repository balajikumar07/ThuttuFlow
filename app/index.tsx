import { Redirect } from 'expo-router';

import { getSettings } from '@/db/queries/settings';
import { useDb } from '@/db/DbProvider';
import { entryRoute } from '@/navigation/entry';

/** Start gate: Welcome until onboarding is finished, then the app. */
export default function Index() {
  const { db } = useDb();
  return <Redirect href={entryRoute(getSettings(db))} />;
}
