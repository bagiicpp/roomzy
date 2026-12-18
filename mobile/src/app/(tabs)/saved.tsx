import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { t } from '@/lib/i18n';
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
        {t('saved.title')}
      </Text>
      {items.length === 0 && (
        <View className="gap-3 rounded-lg bg-card p-4">
          <Text variant="large">{t('saved.emptyTitle')}</Text>
          <Text variant="muted">{t('saved.emptyBody')}</Text>
          <Link href="/analyze" asChild>
            <Button>
              <Text>{t('common.analyzeApartment')}</Text>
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
              {t('saved.rentLine', {
                asking:
                  item.askingRentCents == null
                    ? t('common.notGiven')
                    : t('common.perMonth', { value: euros(item.askingRentCents) }),
                estimated:
                  item.estimatedRentCents == null
                    ? t('common.unavailable')
                    : t('common.perMonth', { value: euros(item.estimatedRentCents) }),
              })}
            </Text>
            <Text variant="muted">
              {item.suitabilityScore == null ? t('common.noScore') : t('saved.score', { value: item.suitabilityScore.toFixed(1) })}
              {item.suitabilityScore != null &&
                item.scoredComponents < item.totalComponents &&
                ` · ${t('common.basedOn', { n: item.scoredComponents, total: item.totalComponents })}`}
            </Text>
            {item.outdated && <Text className="text-sm text-destructive">{t('saved.outdated')}</Text>}
          </Pressable>
        </Link>
      ))}
      <Link href="/compare" asChild>
        <Button variant="outline">
          <Text>{t('common.compare')}</Text>
        </Button>
      </Link>
    </ScrollView>
  );
}
