import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Text } from '@/components/ui/text';
import type { Apartment, ScoreComponentName, ServiceCategory, TravelMode } from '@/lib/api';
import { decimal, duration, euros, signedEuros, t } from '@/lib/i18n';
import { AMENITIES, type AmenityCode } from '@/lib/preferences';
import { listSaved, loadSaved, type SavedApartment, type SavedItem } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { betterIndex, partialBasis } from '@/lib/verdict';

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

type Pair = [SavedApartment, SavedApartment];
/** value is null when unknown, otherwise the number as shown, so equal-looking cells never get a mark. */
type Cell = { text: string; value: number | null; note?: string };
type Row = { label: string; cells: [Cell, Cell]; better?: 'lower' | 'higher' };

/** One row per criterion, each cell made by f for the matching apartment. */
function row(pair: Pair, label: string, f: (s: SavedApartment) => Cell, better?: Row['better']): Row {
  return { label, cells: [f(pair[0]), f(pair[1])], better };
}

function cell(value: number | null | undefined, format: (v: number) => string, unknown: string): Cell {
  return value == null ? { text: unknown, value: null } : { text: format(value), value };
}

const wholeEuros = (cents: number | null | undefined) => (cents == null ? null : Math.round(cents / 100));
const oneDecimal = (v: number | null | undefined) => (v == null ? null : Number(v.toFixed(1)));

/** Sections without the rows that are unknown for both apartments. */
function buildRows(pair: Pair): { title: string; rows: Row[] }[] {
  const perMonth = (n: number) => t('common.perMonth', { value: euros(n * 100) });
  const outOf10 = (v: number) => t('common.outOf10', { value: decimal(v, 1) });
  const score = (s: SavedApartment): Cell => {
    const { suitability } = s.analysis;
    const c = cell(oneDecimal(suitability.score), outOf10, t('common.noScore'));
    const partial = partialBasis(suitability);
    return c.value != null && partial ? { ...c, note: t('common.basedOn', partial) } : c;
  };
  const component = (name: ScoreComponentName) => (s: SavedApartment) =>
    cell(
      oneDecimal(s.analysis.suitability.components.find((x) => x.name === name)?.value),
      outOf10,
      t('common.noData'),
    );
  const travel = (mode: TravelMode) => (s: SavedApartment) => {
    const tt = s.analysis.location.travelTimes?.find((x) => x.mode === mode);
    return cell(tt && Math.round(tt.minutes), duration, t('common.unavailable'));
  };
  const service = (category: ServiceCategory) => (s: SavedApartment) =>
    cell(
      s.analysis.location.nearbyServices?.find((x) => x.category === category)?.count,
      (n) => t('compare.withinKm', { n }),
      t('common.unavailable'),
    );
  const amenity = (code: AmenityCode) => (s: SavedApartment) => {
    const has = s.apartment.amenities?.[code];
    return cell(has === undefined ? null : Number(has), (v) => t(v ? 'common.yes' : 'common.no'), t('common.notSure'));
  };
  const given = (get: (a: Apartment) => number | null | undefined, unit = '') => (s: SavedApartment) =>
    cell(get(s.apartment), (v) => `${decimal(v)}${unit}`, t('common.notGiven'));

  return [
    {
      title: t('common.rent'),
      rows: [
        row(
          pair,
          t('common.askingRent'),
          (s) => cell(wholeEuros(s.apartment.askingRentCents), perMonth, t('common.notGiven')),
          'lower',
        ),
        row(pair, t('common.estimatedRent'), (s) =>
          cell(wholeEuros(s.analysis.estimatedRentCents), perMonth, t('common.unavailable')),
        ),
        row(
          pair,
          t('compare.askingVsEstimate'),
          (s) =>
            cell(
              wholeEuros(s.analysis.rentDifferenceCents),
              (n) => signedEuros(n * 100),
              t('common.unavailable'),
            ),
          'lower',
        ),
      ],
    },
    {
      title: t('compare.characteristics'),
      rows: [
        // Not marked: whether a larger flat is better depends on the target size, which the score covers.
        row(pair, t('common.size'), given((a) => a.sizeM2, ' m²')),
        row(pair, t('common.rooms'), given((a) => a.rooms)),
        row(pair, t('common.floor'), given((a) => a.floor)),
        row(pair, t('common.buildingFloors'), given((a) => a.buildingFloors)),
        row(pair, t('common.yearBuilt'), given((a) => a.yearBuilt)),
        ...AMENITIES.map((a) => row(pair, t(`amenity.${a.code}`), amenity(a.code))),
      ],
    },
    {
      title: t('common.suitabilityScore'),
      rows: [
        row(pair, t('compare.score'), score, 'higher'),
        ...(Object.keys(COMPONENT_LABELS) as ScoreComponentName[]).map((n) =>
          row(pair, COMPONENT_LABELS[n], component(n), 'higher'),
        ),
      ],
    },
    {
      title: t('common.location'),
      rows: [
        ...(Object.keys(MODE_LABELS) as TravelMode[]).map((m) =>
          row(pair, t('compare.toDestination', { mode: MODE_LABELS[m] }), travel(m), 'lower'),
        ),
        ...(Object.keys(CATEGORY_LABELS) as ServiceCategory[]).map((c) => row(pair, CATEGORY_LABELS[c], service(c))),
      ],
    },
  ]
    .map((section) => ({ ...section, rows: section.rows.filter((r) => r.cells.some((c) => c.value != null)) }))
    .filter((section) => section.rows.length > 0);
}

function RowView({ label, cells, better }: Row) {
  const best = better && betterIndex([cells[0].value, cells[1].value], better);
  return (
    // The label has its own line, so long Slovenian words fit at large text sizes.
    <View className="gap-1 border-t border-border pt-2">
      <Text variant="muted">{label}</Text>
      <View className="flex-row gap-4">
        {cells.map((c, i) => (
          <View key={i} className="flex-1">
            <Text
              className={cn(i === best && 'font-sans-semibold text-success')}
              aria-label={i === best ? t('compare.better', { value: c.text }) : undefined}>
              {i === best ? `${c.text} ▲` : c.text}
            </Text>
            {c.note && <Text variant="muted">{c.note}</Text>}
          </View>
        ))}
      </View>
    </View>
  );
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

  const shown = selected.length === 2 ? pair : null;

  return (
    // The apartment names (child 1) stay in view while the rows scroll.
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-6"
      stickyHeaderIndices={shown ? [1] : undefined}>
      <View className="gap-4">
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
      </View>
      {shown && (
        // Same horizontal padding and border as the cards, so names line up with their values.
        <View className="flex-row gap-4 border-x border-background bg-background px-4 py-2">
          {shown.map((s, i) => (
            <View key={selected[i]} className="flex-1 gap-1">
              <Text className="font-sans-semibold" numberOfLines={3}>
                {s.locationLabel}
              </Text>
              {s.outdated && <Text className="text-sm text-destructive">{t('saved.outdated')}</Text>}
            </View>
          ))}
        </View>
      )}
      {shown && (
        <View className="gap-4">
          {buildRows(shown).map((section) => (
            <View key={section.title} className="gap-2 rounded-xl border border-border bg-card p-4">
              <Text variant="h4">{section.title}</Text>
              {section.rows.map((r) => (
                <RowView key={r.label} {...r} />
              ))}
            </View>
          ))}
          <Text variant="muted">{t('compare.legend')}</Text>
          <Text variant="muted">{t('compare.note')}</Text>
        </View>
      )}
    </ScrollView>
  );
}
