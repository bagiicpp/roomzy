import '../../global.css';

import {
  FamiljenGrotesk_400Regular,
  FamiljenGrotesk_500Medium,
  FamiljenGrotesk_600SemiBold,
  FamiljenGrotesk_700Bold,
} from '@expo-google-fonts/familjen-grotesk';
import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useColorScheme } from 'nativewind';
import { useEffect, useState } from 'react';

import { migrate } from '@/lib/database';
import { useI18n } from '@/lib/i18n';
import { NAV_THEME, savedTheme } from '@/lib/theme';

/** The paint under the header shows through. */
const PAINTED_HEADER = { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } };

export default function RootLayout() {
  const { colorScheme = 'light' } = useColorScheme();
  const { t } = useI18n();
  const [fontsLoaded] = useFonts({
    FamiljenGrotesk_400Regular,
    FamiljenGrotesk_500Medium,
    FamiljenGrotesk_600SemiBold,
    FamiljenGrotesk_700Bold,
  });

  // Android shows the root view between screens during a back transition; it is white by default.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(NAV_THEME[colorScheme].colors.background);
  }, [colorScheme]);

  // A chosen theme reaches the styles with a native event; don't paint the phone's theme before it.
  const [ready, setReady] = useState(false);
  const theme = ready ? null : savedTheme();
  if (theme === 'system' || theme === colorScheme) setReady(true);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 500); // never stay blank
    return () => clearTimeout(timer);
  }, []);

  if (!fontsLoaded || !ready) return null;

  return (
    <SQLiteProvider databaseName="roomzy.db" onInit={migrate}>
      <ThemeProvider value={NAV_THEME[colorScheme]}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: NAV_THEME[colorScheme].colors.background },
            headerShadowVisible: false,
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ title: '' }} />
          <Stack.Screen name="settings" options={{ title: t('screen.settings') }} />
          <Stack.Screen name="compare" options={{ title: t('screen.compare') }} />
          <Stack.Screen name="result" options={{ title: t('common.analysis'), ...PAINTED_HEADER }} />
          {/* Fades, because the tapped card itself grows into the screen. */}
          <Stack.Screen
            name="apartment/[id]"
            options={{ title: t('screen.apartment'), ...PAINTED_HEADER, animation: 'fade' }}
          />
        </Stack>
        <PortalHost />
      </ThemeProvider>
    </SQLiteProvider>
  );
}
