import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { copy } from '@/copy';
import { useUiStore } from '@/state/uiStore';
import { useTheme } from '@/theme';

import { DbOpenError, openDb, type OpenedDb } from './client';
import { getSettings, setSetting } from './queries/settings';

const DbContext = createContext<OpenedDb | null>(null);
const RestartContext = createContext<() => void>(() => {});

export function useDb(): OpenedDb {
  const v = useContext(DbContext);
  if (!v) throw new Error('useDb() must be used inside <DbProvider>');
  return v;
}

/** Re-opens the database from scratch (after "Erase all data"). */
export function useDbRestart(): () => void {
  return useContext(RestartContext);
}

type State =
  | { status: 'opening' }
  | { status: 'ready'; opened: OpenedDb }
  | { status: 'error'; code: keyof typeof copy.boot.errors };

/**
 * Opens the encrypted database once, loads saved settings into the UI store, and keeps
 * theme/mode changes saved. Children render only when the database is ready.
 */
export function DbProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'opening' });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    openDb()
      .then((opened) => {
        if (!live) return;
        const st = getSettings(opened.db);
        useUiStore.setState({ theme: st.theme, mode: st.mode, masked: st.mask_default });
        setState({ status: 'ready', opened });
      })
      .catch((e: unknown) => {
        if (!live) return;
        const code = e instanceof DbOpenError ? e.code : 'unknown';
        if (__DEV__) console.warn('[db] open failed', e);
        setState({ status: 'error', code });
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = () => {
    setState({ status: 'opening' });
    setAttempt((n) => n + 1);
  };

  // Persist theme and mode whenever they change after boot.
  const db = state.status === 'ready' ? state.opened.db : null;
  useEffect(() => {
    if (!db) return;
    return useUiStore.subscribe((s, prev) => {
      if (s.theme !== prev.theme) setSetting(db, 'theme', s.theme);
      if (s.mode !== prev.mode) setSetting(db, 'mode', s.mode);
    });
  }, [db]);

  if (state.status === 'ready') {
    return (
      <RestartContext.Provider value={retry}>
        <DbContext.Provider value={state.opened}>{children}</DbContext.Provider>
      </RestartContext.Provider>
    );
  }
  return <BootScreen state={state} onRetry={retry} />;
}

function BootScreen({
  state,
  onRetry,
}: {
  state: Exclude<State, { status: 'ready' }>;
  onRetry: () => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.boot, { backgroundColor: t.c.canvas }]}>
      {state.status === 'opening' ? (
        <>
          <ActivityIndicator color={t.c.brand} />
          <AppText color="sub">{copy.boot.opening}</AppText>
        </>
      ) : (
        <>
          <AppText variant="title" align="center">
            {copy.boot.errorTitle}
          </AppText>
          <AppText color="sub" align="center">
            {copy.boot.errors[state.code]}
          </AppText>
          <Button label={copy.boot.retry} variant="secondary" onPress={onRetry} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
});
