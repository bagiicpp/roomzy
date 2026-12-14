import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { listSaved, type SavedItem } from '@/lib/saved';

const euros = (cents: number) => `€${Math.round(cents / 100)}`;

export default function Saved() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<SavedItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      listSaved(db).then(setItems);
    }, [db]),
  );

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-6">
      <Text className="font-display text-3xl" role="heading">
        Saved apartments
      </Text>
      {items.length === 0 && (
        <View className="gap-3 rounded-lg bg-card p-4">
          <Text variant="large">Nothing saved yet</Text>
          <Text variant="muted">Analyze an apartment and save it to see it here.</Text>
          <Link href="/analyze" asChild>
            <Button>
              <Text>Analyze an apartment</Text>
            </Button>
          </Link>
        </View>
      )}
      {items.map((item) => (
        <Link
          key={item.id}
          href={{ pathname: '/apartment/[id]', params: { id: String(item.id) } }}
          asChild>
          <Pressable className="gap-1 rounded-xl border border-border bg-card p-4">
            <Text variant="large">{item.locationLabel}</Text>
            <Text variant="muted">
              Asking {item.askingRentCents == null ? 'not given' : `${euros(item.askingRentCents)} / mo`}
              {' · '}
              Estimated{' '}
              {item.estimatedRentCents == null ? 'unavailable' : `${euros(item.estimatedRentCents)} / mo`}
            </Text>
            <Text variant="muted">
              {item.suitabilityScore == null ? 'No score' : `Score ${item.suitabilityScore.toFixed(1)} / 10`}
            </Text>
            {item.outdated && <Text className="text-sm text-destructive">Outdated</Text>}
          </Pressable>
        </Link>
      ))}
      <Link href="/compare" asChild>
        <Button variant="outline">
          <Text>Compare</Text>
        </Button>
      </Link>
    </ScrollView>
  );
}
