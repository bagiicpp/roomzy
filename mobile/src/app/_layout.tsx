import '../../global.css';

import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold } from '@expo-google-fonts/geist';
import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';

import { migrate } from '@/lib/database';
import { t } from '@/lib/i18n';
import { NAV_THEME } from '@/lib/theme';

export default function RootLayout() {
  const { colorScheme = 'light' } = useColorScheme();
  const [fontsLoaded] = useFonts({
    Fraunces_600SemiBold,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
  });

  // Android shows the root view between screens during a back transition; it is white by default.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(NAV_THEME[colorScheme].colors.background);
  }, [colorScheme]);

  if (!fontsLoaded) return null;

  return (
    <SQLiteProvider databaseName="roomzy.db" onInit={migrate}>
      <ThemeProvider value={NAV_THEME[colorScheme]}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="preferences" options={{ title: t('screen.preferences') }} />
          <Stack.Screen name="compare" options={{ title: t('screen.compare') }} />
          <Stack.Screen name="apartment/[id]" options={{ title: t('screen.apartment') }} />
        </Stack>
        <PortalHost />
      </ThemeProvider>
    </SQLiteProvider>
  );
}
