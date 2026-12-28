import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { ApartmentCard } from '@/components/apartment-card';
import { EmptyState } from '@/components/empty-state';
import { Footer, Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/lib/i18n';
import { listSaved, type SavedItem } from '@/lib/saved';

export default function Saved() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const [items, setItems] = useState<SavedItem[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved(db).then(setItems);
    }, [db]),
  );

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-3 px-4 pb-8 pt-4">
        <Text variant="h1" className="px-1 pb-2">
          {t('saved.title')}
        </Text>
        {items?.length === 0 && <EmptyState title={t('saved.emptyTitle')} body={t('saved.emptyBody')} />}
        {items?.map((item) => (
          <Animated.View key={item.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition.springify()}>
            <ApartmentCard item={item} />
          </Animated.View>
        ))}
      </ScrollView>
      {items !== null && items.length > 1 && (
        <Footer>
          <Link href="/compare" asChild>
            <Button size="lg">
              <Text>{t('common.compare')}</Text>
            </Button>
          </Link>
        </Footer>
      )}
    </Screen>
  );
}
