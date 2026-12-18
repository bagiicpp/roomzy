import { Link, router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getPreferences, hasSeenOnboarding, markOnboardingSeen } from '@/lib/database';
import { decimal, euros, t } from '@/lib/i18n';
import type { Preferences } from '@/lib/preferences';
import { listSaved, type SavedItem } from '@/lib/saved';

const RECENT = 3;

export default function Home() {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [recent, setRecent] = useState<SavedItem[]>([]);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      getPreferences(db).then(setPrefs);
      listSaved(db).then((items) => setRecent(items.slice(0, RECENT)));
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

  const facts = [
    {
      label: t('home.budget'),
      value: prefs?.budgetCents != null ? t('home.budgetValue', { value: euros(prefs.budgetCents) }) : t('common.notSet'),
    },
    { label: t('common.size'), value: prefs?.targetSizeM2 != null ? `${decimal(prefs.targetSizeM2)} m²` : t('common.notSet') },
    { label: t('common.destination'), value: prefs?.destination?.label ?? t('common.notSet') },
  ];

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 p-6"
      contentContainerStyle={{ paddingTop: insets.top + 24 }}>
      <View className="flex-row items-center justify-between">
        <Text className="font-display text-2xl">roomzy.</Text>
        <Link href="/preferences" asChild>
          <Button variant="outline" size="icon" className="rounded-full bg-card" aria-label={t('screen.preferences')}>
            <Icon as={SlidersHorizontal} size={20} />
          </Button>
        </Link>
      </View>
      <View className="gap-2">
        <Text className="font-display text-4xl" role="heading">
          {t('home.title')}
        </Text>
        <Text className="text-muted-foreground">{t('home.intro')}</Text>
      </View>
      {isEmpty ? (
        <View className="gap-3 rounded-lg bg-card p-4">
          <Text variant="large">{t('home.noPrefsTitle')}</Text>
          <Text variant="muted">{t('home.noPrefsBody')}</Text>
          <Link href="/preferences" asChild>
            <Button variant="outline">
              <Text>{t('home.setPreferences')}</Text>
            </Button>
          </Link>
        </View>
      ) : (
        <View className="gap-3 rounded-xl bg-ink p-5">
          <Text className="text-sm font-sans-semibold text-ink-foreground">{t('home.yourPreferences')}</Text>
          <View className="flex-row flex-wrap gap-x-6 gap-y-3">
            {facts.map((fact) => (
              <View key={fact.label} className="gap-0.5">
                <Text className="text-sm text-ink-foreground/70">{fact.label}</Text>
                <Text className="font-sans-semibold text-ink-foreground">{fact.value}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <Link href="/analyze" asChild>
        <Button>
          <Text>{t('common.analyzeApartment')}</Text>
        </Button>
      </Link>
      {recent.length > 0 && (
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text variant="h4">{t('home.recent')}</Text>
            <Link href="/saved" asChild>
              <Pressable role="link" className="min-h-11 justify-center">
                <Text className="text-sm font-sans-medium text-primary">{t('home.seeAll')}</Text>
              </Pressable>
            </Link>
          </View>
          {recent.map((item) => (
            <Link key={item.id} href={{ pathname: '/apartment/[id]', params: { id: String(item.id) } }} asChild>
              <Pressable className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4">
                <View className="flex-1 gap-1">
                  <Text variant="large">{item.locationLabel}</Text>
                  <Text variant="muted">
                    {[
                      item.askingRentCents != null &&
                        t('common.perMonth', { value: euros(item.askingRentCents) }),
                      `${decimal(item.sizeM2)} m²`,
                      `${t('common.rooms')}: ${decimal(item.rooms)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {item.outdated && <Text className="text-sm text-destructive">{t('saved.outdated')}</Text>}
                </View>
                <Text className="rounded-full bg-accent px-3 py-1 font-sans-medium">
                  {item.suitabilityScore == null ? t('common.noScore') : decimal(item.suitabilityScore, 1)}
                </Text>
              </Pressable>
            </Link>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
