import { router, Stack } from 'expo-router';
import { Pressable } from 'react-native';

import { PreferencesForm } from '@/components/preferences-form';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/lib/i18n';

/** First launch: the preferences form full screen, without the tab bar. */
export default function Welcome() {
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerRight: () => (
            <Pressable role="button" onPress={() => router.back()} className="min-h-12 justify-center px-2 active:opacity-60">
              <Text className="font-sans-semibold underline">{t('preferences.skip')}</Text>
            </Pressable>
          ),
        }}
      />
      <PreferencesForm onboarding />
    </>
  );
}
