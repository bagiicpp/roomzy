import { Link, router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRight, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ApartmentCard } from '@/components/apartment-card';
import { PressScale } from '@/components/press-scale';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getPreferences, hasSeenOnboarding, markOnboardingSeen } from '@/lib/database';
import { decimal, euros, t } from '@/lib/i18n';
import { usePaint } from '@/lib/paint';
import type { Preferences } from '@/lib/preferences';
import { listSaved, nextApartmentId, type SavedItem } from '@/lib/saved';

const RECENT = 3;

export default function Home() {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [recent, setRecent] = useState<SavedItem[]>([]);
  const [nextId, setNextId] = useState(1);
  // The next apartment's paint: what the student analyzes from here comes out in this colour.
  const next = usePaint(nextId).own;

  useFocusEffect(
    useCallback(() => {
      getPreferences(db).then(setPrefs);
      listSaved(db).then((items) => setRecent(items.slice(0, RECENT)));
      nextApartmentId(db).then(setNextId);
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
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 px-4 pb-8 pt-4">
        <View className="flex-row items-center justify-between px-1">
          <Text className="font-display text-2xl">roomzy.</Text>
          <Link href="/preferences" asChild>
            <Button variant="outline" size="icon" aria-label={t('screen.preferences')}>
              <Icon as={SlidersHorizontal} size={20} />
            </Button>
          </Link>
        </View>

        <PressScale role="link" onPress={() => router.navigate('/analyze')}>
          <View className="gap-3 rounded-[28px] p-5 pt-7" style={{ backgroundColor: next.color }}>
            <Text className="font-display text-4xl leading-[42px]" style={{ color: next.on }}>
              {t('home.title')}
            </Text>
            <Text className="leading-6" style={{ color: next.on }}>
              {t('home.intro')}
            </Text>
            <View
              className="mt-3 min-h-14 flex-row items-center justify-between gap-3 rounded-lg px-5 py-3"
              style={{ backgroundColor: next.on }}>
              <Text className="flex-1 text-lg font-sans-semibold leading-6" style={{ color: next.color }}>
                {t('common.analyzeApartment')}
              </Text>
              <Icon as={ArrowRight} size={22} strokeWidth={2.5} color={next.color} />
            </View>
          </View>
        </PressScale>

        {prefs !== null && (
          <PressScale role="link" onPress={() => router.push('/preferences')}>
            <View className="gap-3 rounded-xl bg-card p-4">
              <Text className="text-lg font-sans-semibold leading-6">
                {t(isEmpty ? 'home.noPrefsTitle' : 'home.yourPreferences')}
              </Text>
              {isEmpty ? (
                <Text variant="muted">{t('home.noPrefsBody')}</Text>
              ) : (
                <View className="flex-row flex-wrap gap-x-6 gap-y-3">
                  {facts.map((fact) => (
                    <View key={fact.label} className="shrink">
                      <Text variant="muted">{fact.label}</Text>
                      <Text className="font-sans-semibold">{fact.value}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </PressScale>
        )}

        {recent.length > 0 && (
          <View className="gap-3">
            <View className="flex-row items-center justify-between px-1">
              <Text variant="h4">{t('home.recent')}</Text>
              <Link href="/saved" asChild>
                <Pressable role="link" className="min-h-12 justify-center active:opacity-60">
                  <Text className="font-sans-semibold underline">{t('home.seeAll')}</Text>
                </Pressable>
              </Link>
            </View>
            {recent.map((item) => (
              <ApartmentCard key={item.id} item={item} />
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
