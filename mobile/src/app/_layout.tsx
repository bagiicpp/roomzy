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
import { useEffect } from 'react';

import { migrate } from '@/lib/database';
import { t } from '@/lib/i18n';
import { NAV_THEME } from '@/lib/theme';

/** The paint under the header shows through. */
const PAINTED_HEADER = { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } };

export default function RootLayout() {
  const { colorScheme = 'light' } = useColorScheme();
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

  if (!fontsLoaded) return null;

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
          <Stack.Screen name="preferences" options={{ title: t('screen.preferences') }} />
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
