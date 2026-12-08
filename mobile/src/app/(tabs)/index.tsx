import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { getPreferences } from '@/lib/database';
import type { Preferences } from '@/lib/preferences';

export default function Home() {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<Preferences | null>(null);

  useFocusEffect(
    useCallback(() => {
      getPreferences(db).then(setPrefs);
    }, [db]),
  );

  return (
    <View className="flex-1 gap-6 bg-background p-6">
      <Text className="font-display text-4xl">Smarter renting starts here.</Text>
      <View className="gap-1 rounded-lg bg-card p-4">
        <Text variant="muted">
          Budget:{' '}
          {prefs?.budgetCents != null ? `€${prefs.budgetCents / 100}/month` : 'not set'}
        </Text>
        <Text variant="muted">Destination: {prefs?.destination?.label ?? 'not set'}</Text>
      </View>
      <Link href="/preferences" asChild>
        <Button variant="outline">
          <Text>Preferences</Text>
        </Button>
      </Link>
    </View>
  );
}
