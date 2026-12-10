import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStatusBar } from '@/components/AppStatusBar';
import { ToastProvider } from '@/components/Toast';
import { DbProvider } from '@/db/DbProvider';
import { ThemeProvider, useTheme } from '@/theme';

/** Inter is bundled in the app (from @expo-google-fonts/inter): nothing is downloaded. */
function Root() {
  const t = useTheme();
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: t.c.canvas }} />;
  return (
    <DbProvider>
      <BottomSheetModalProvider>
        <ToastProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: t.c.canvas },
              animation: 'fade',
            }}
          />
        </ToastProvider>
      </BottomSheetModalProvider>
    </DbProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppStatusBar />
          <Root />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
