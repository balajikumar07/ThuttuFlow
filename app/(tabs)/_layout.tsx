/**
 * The signed-in app: 4 tabs + the centre Add button, the global Add entry sheet, and the
 * app lock on top. The lock covers everything on cold start and after the auto-lock time.
 */
import { Tabs } from 'expo-router';
import { useEffect, useLayoutEffect } from 'react';
import { AppState, View } from 'react-native';
import { count, isNull } from 'drizzle-orm';

import { TabBar, type TabKey } from '@/components';
import { AddEntrySheet } from '@/components/add/AddEntrySheet';
import { LockScreen } from '@/components/lock/LockScreen';
import { useDb } from '@/db/DbProvider';
import { getSettings } from '@/db/queries/settings';
import { transactions } from '@/db/schema';
import { shouldLockOnResume } from '@/domain/lockout';
import { useSmsSync } from '@/sms/useSmsSync';
import { useAddSheet } from '@/state/addSheetStore';
import { useLockStore } from '@/state/lockStore';
import { useTheme } from '@/theme';

const TAB_KEYS: readonly TabKey[] = ['home', 'ledger', 'borrowed', 'accounts'];
/** Screens inside the lock but without the tab bar (Profile keeps it, with no tab highlighted). */
const NO_TAB_BAR = ['reports', 'change-pin', 'rules', 'ignored', 'categories', 'sms-test'];

export default function TabsLayout() {
  const t = useTheme();
  const { db } = useDb();
  const locked = useLockStore((s) => s.locked);
  const showAdd = useAddSheet((s) => s.show);
  useSmsSync(db);

  useLayoutEffect(() => {
    useLockStore.getState().setArmed(true);
    return () => useLockStore.getState().setArmed(false);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const lock = useLockStore.getState();
      if (lock.authBusy || lock.locked) return;
      const now = Date.now();
      if (state === 'background') {
        const setting = getSettings(db).auto_lock;
        if (setting === 'immediate') {
          useAddSheet.getState().hide();
          lock.lock();
        } else lock.setBackgroundedAt(now);
      } else if (state === 'active') {
        if (shouldLockOnResume(lock.backgroundedAt, now, getSettings(db).auto_lock)) {
          useAddSheet.getState().hide();
          lock.lock();
        } else lock.setBackgroundedAt(null);
      }
    });
    return () => sub.remove();
  }, [db]);

  const txCount = () =>
    db.select({ n: count() }).from(transactions).where(isNull(transactions.deletedAt)).get()?.n ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.c.canvas }}>
      <Tabs
        backBehavior="history"
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.c.canvas } }}
        tabBar={(p) => {
          const name = p.state.routes[p.state.index]?.name ?? 'home';
          if (NO_TAB_BAR.includes(name)) return null;
          const active = (TAB_KEYS as readonly string[]).includes(name) ? (name as TabKey) : null;
          return (
            <TabBar
              active={active}
              onTab={(k) => {
                const route = p.state.routes.find((r) => r.name === k);
                if (route) p.navigateToTab(route.key);
              }}
              onAdd={() => showAdd('exp')}
            />
          );
        }}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="ledger" />
        <Tabs.Screen name="borrowed" />
        <Tabs.Screen name="accounts" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="reports" />
        <Tabs.Screen name="change-pin" />
        <Tabs.Screen name="rules" />
        <Tabs.Screen name="ignored" />
        <Tabs.Screen name="categories" />
        <Tabs.Screen name="sms-test" />
      </Tabs>
      {!locked ? <AddEntrySheet /> : null}
      {locked ? <LockScreen txCount={txCount} /> : null}
    </View>
  );
}
