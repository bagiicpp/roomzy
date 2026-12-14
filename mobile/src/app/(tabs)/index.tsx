import { Link, router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { getPreferences, hasSeenOnboarding, markOnboardingSeen } from '@/lib/database';
import { t } from '@/lib/i18n';
import type { Preferences } from '@/lib/preferences';

export default function Home() {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<Preferences | null>(null);

  useFocusEffect(
    useCallback(() => {
      getPreferences(db).then(setPrefs);
      // First launch: show the preferences screen once; marked seen now so leaving it never loops.
      hasSeenOnboarding(db).then(async (seen) => {
        if (seen) return;
        await markOnboardingSeen(db);
        router.push({ pathname: '/preferences', params: { onboarding: '1' } });
      });
    }, [db]),
  );

  const isEmpty =
    prefs !== null &&
    prefs.budgetCents === null &&
    prefs.targetSizeM2 === null &&
    prefs.destination === null &&
    prefs.amenities.length === 0;

  return (
    <View className="flex-1 gap-6 bg-background p-6">
      <Text className="font-display text-4xl" role="heading">
        {t('home.title')}
      </Text>
      {isEmpty ? (
        <View className="gap-1 rounded-lg bg-card p-4">
          <Text variant="large">{t('home.noPrefsTitle')}</Text>
          <Text variant="muted">{t('home.noPrefsBody')}</Text>
        </View>
      ) : (
        <View className="gap-1 rounded-lg bg-card p-4">
          <Text variant="muted">
            {t('home.budget', {
              value:
                prefs?.budgetCents != null
                  ? t('home.budgetValue', { n: prefs.budgetCents / 100 })
                  : t('common.notSet'),
            })}
          </Text>
          <Text variant="muted">
            {t('home.destination', { value: prefs?.destination?.label ?? t('common.notSet') })}
          </Text>
        </View>
      )}
      <Link href="/preferences" asChild>
        <Button variant={isEmpty ? 'default' : 'outline'}>
          <Text>{isEmpty ? t('home.setPreferences') : t('screen.preferences')}</Text>
        </Button>
      </Link>
    </View>
  );
}
