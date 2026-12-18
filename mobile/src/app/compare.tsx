import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Text } from '@/components/ui/text';
import type { ScoreComponentName, ServiceCategory, TravelMode } from '@/lib/api';
import { t } from '@/lib/i18n';
import { AMENITIES } from '@/lib/preferences';
import { listSaved, loadSaved, type SavedApartment, type SavedItem } from '@/lib/saved';
import { partialBasis } from '@/lib/verdict';

const euros = (cents: number) => `€${Math.round(cents / 100)}`;

// Same labels as analysis-view.tsx.
const COMPONENT_LABELS: Record<ScoreComponentName, string> = {
  affordability: t('component.affordability'),
  size: t('component.size'),
  location: t('component.location'),
  amenities: t('component.amenities'),
};
const MODE_LABELS: Record<TravelMode, string> = {
  walk: t('mode.walk'),
  bike: t('mode.bike'),
  transit: t('mode.transit'),
  car: t('mode.car'),
};
const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  grocery: t('category.grocery'),
  transit_stop: t('category.transit_stop'),
  pharmacy: t('category.pharmacy'),
  gym: t('category.gym'),
};

/** On its own line under the score; empty when all components have a value. */
function basis(s: SavedApartment): string {
  const partial = partialBasis(s.analysis.suitability);
  return partial ? `\n${t('common.basedOn', partial)}` : '';
}

type Pair = [SavedApartment, SavedApartment];
type Row = { label: string; values: [string, string] };

/** One row per criterion, each cell formatted by f for the matching apartment. */
function rows(pair: Pair, label: string, f: (s: SavedApartment) => string): Row {
  return { label, values: [f(pair[0]), f(pair[1])] };
}

function buildRows(pair: Pair): { title: string; rows: Row[] }[] {
  const score = (name: ScoreComponentName) => (s: SavedApartment) => {
    const c = s.analysis.suitability.components.find((x) => x.name === name);
    if (!c || c.value == null) return t('common.noData');
    return t('common.outOf10', { value: c.value.toFixed(1) });
  };
  const travel = (mode: TravelMode) => (s: SavedApartment) => {
    const tt = s.analysis.location.travelTimes?.find((x) => x.mode === mode);
    return tt ? t('common.minutes', { n: Math.round(tt.minutes) }) : t('common.unavailable');
  };
  const service = (category: ServiceCategory) => (s: SavedApartment) => {
    const n = s.analysis.location.nearbyServices?.find((x) => x.category === category);
    return n ? t('compare.withinKm', { n: n.count }) : t('common.unavailable');
  };
  const amenity = (code: (typeof AMENITIES)[number]['code']) => (s: SavedApartment) => {
    const has = s.apartment.amenities?.[code];
    return has === undefined ? t('common.notSure') : has ? t('common.yes') : t('common.no');
  };
  const orDash = (v: number | null | undefined, unit = '') => (v == null ? t('common.notGiven') : `${v}${unit}`);

  return [
    {
      title: t('common.rent'),
      rows: [
        rows(pair, t('common.askingRent'), (s) =>
          s.apartment.askingRentCents == null
            ? t('common.notGiven')
            : t('common.perMonth', { value: euros(s.apartment.askingRentCents) }),
        ),
        rows(pair, t('common.estimatedRent'), (s) =>
          s.analysis.estimatedRentCents == null
            ? t('common.unavailable')
            : t('common.perMonth', { value: euros(s.analysis.estimatedRentCents) }),
        ),
      ],
    },
    {
      title: t('compare.characteristics'),
      rows: [
        rows(pair, t('common.size'), (s) => `${s.apartment.sizeM2} m²`),
        rows(pair, t('common.rooms'), (s) => String(s.apartment.rooms)),
        rows(pair, t('common.floor'), (s) => orDash(s.apartment.floor)),
        rows(pair, t('common.buildingFloors'), (s) => orDash(s.apartment.buildingFloors)),
        rows(pair, t('common.yearBuilt'), (s) => orDash(s.apartment.yearBuilt)),
        ...AMENITIES.map((a) => rows(pair, t(`amenity.${a.code}`), amenity(a.code))),
      ],
    },
    {
      title: t('common.suitabilityScore'),
      rows: [
        rows(pair, t('compare.score'), (s) =>
          s.analysis.suitability.score == null
            ? t('common.noScore')
            : t('common.outOf10', { value: s.analysis.suitability.score.toFixed(1) }) + basis(s),
        ),
        ...(Object.keys(COMPONENT_LABELS) as ScoreComponentName[]).map((n) =>
          rows(pair, COMPONENT_LABELS[n], score(n)),
        ),
      ],
    },
    {
      title: t('common.location'),
      rows: [
        ...(Object.keys(MODE_LABELS) as TravelMode[]).map((m) => rows(pair, t('compare.toDestination', { mode: MODE_LABELS[m] }), travel(m))),
        ...(Object.keys(CATEGORY_LABELS) as ServiceCategory[]).map((c) => rows(pair, CATEGORY_LABELS[c], service(c))),
      ],
    },
  ];
}

export default function Compare() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [pair, setPair] = useState<Pair | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved(db).then(setItems);
    }, [db]),
  );

  // `items` is in the deps so a focus reload also refreshes the outdated flags.
  useEffect(() => {
    if (selected.length !== 2) return;
    Promise.all(selected.map((id) => loadSaved(db, id))).then(([a, b]) => setPair(a && b ? [a, b] : null));
  }, [db, selected, items]);

  const toggle = (id: number) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 2 ? [...s, id] : s));

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-6">
      <Text className="font-display text-3xl" role="heading">{t('compare.title')}</Text>
      {items.length < 2 ? (
        <>
          <Text variant="muted">{t('compare.needTwo', { n: items.length })}</Text>
          <Link href="/analyze" asChild>
            <Button>
              <Text>{t('common.analyzeApartment')}</Text>
            </Button>
          </Link>
        </>
      ) : (
        <Text variant="muted">{t('compare.pick')}</Text>
      )}
      {items.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => toggle(item.id)}
          className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4">
          <Checkbox
            checked={selected.includes(item.id)}
            onCheckedChange={() => toggle(item.id)}
            disabled={selected.length === 2 && !selected.includes(item.id)}
          />
          <Text className="flex-1">{item.locationLabel}</Text>
        </Pressable>
      ))}
      {pair && selected.length === 2 && (
        <>
          <View className="flex-row gap-2">
            <View className="w-28" />
            {pair.map((s, i) => (
              <View key={selected[i]} className="flex-1 gap-1">
                <Text className="font-sans-semibold">{s.locationLabel}</Text>
                {s.outdated && (
                  <Text className="text-sm text-destructive">
                    {t('common.outdated')}
                  </Text>
                )}
              </View>
            ))}
          </View>
          {buildRows(pair).map((section) => (
            <View key={section.title} className="gap-2 rounded-xl border border-border bg-card p-4">
              <Text variant="h4">{section.title}</Text>
              {section.rows.map((r) => (
                <View key={r.label} className="flex-row gap-2">
                  <Text variant="muted" className="w-28">
                    {r.label}
                  </Text>
                  <Text className="flex-1">{r.values[0]}</Text>
                  <Text className="flex-1">{r.values[1]}</Text>
                </View>
              ))}
            </View>
          ))}
          <Text variant="muted">{t('compare.note')}</Text>
        </>
      )}
    </ScrollView>
  );
}
