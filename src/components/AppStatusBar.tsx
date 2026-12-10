import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { setBackgroundColorAsync } from 'expo-system-ui';
import { useEffect } from 'react';

import { useTheme } from '@/theme';

/**
 * Keeps the Android status bar, navigation bar and root window in step with the theme:
 * dark icons in Day, light icons in Dark, and the window colour = canvas.
 * (Android 15+ is edge-to-edge, so the bars are transparent over our canvas.)
 */
export function AppStatusBar() {
  const t = useTheme();
  const style = t.scheme === 'dark' ? 'light' : 'dark';
  useEffect(() => {
    void setBackgroundColorAsync(t.c.canvas);
  }, [t.c.canvas]);
  return (
    <>
      <StatusBar style={style} />
      <NavigationBar style={style} />
    </>
  );
}
