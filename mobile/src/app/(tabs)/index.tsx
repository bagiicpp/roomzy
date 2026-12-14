import { Link, router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { getPreferences, hasSeenOnboarding, markOnboardingSeen } from '@/lib/database';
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
        Smarter renting starts here.
      </Text>
      {isEmpty ? (
        <View className="gap-1 rounded-lg bg-card p-4">
          <Text variant="large">No preferences yet</Text>
          <Text variant="muted">
            Set your budget, destination and amenities to get a suitability score for each apartment.
          </Text>
        </View>
      ) : (
        <View className="gap-1 rounded-lg bg-card p-4">
          <Text variant="muted">
            Budget:{' '}
            {prefs?.budgetCents != null ? `€${prefs.budgetCents / 100}/month` : 'not set'}
          </Text>
          <Text variant="muted">Destination: {prefs?.destination?.label ?? 'not set'}</Text>
        </View>
      )}
      <Link href="/preferences" asChild>
        <Button variant={isEmpty ? 'default' : 'outline'}>
          <Text>{isEmpty ? 'Set preferences' : 'Preferences'}</Text>
        </Button>
      </Link>
    </View>
  );
}
