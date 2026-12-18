import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check, Triangle } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { PressScale } from '@/components/press-scale';
import { Footer } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Apartment, ScoreComponentName, ServiceCategory, TravelMode } from '@/lib/api';
import { decimal, duration, euros, signedEuros, t } from '@/lib/i18n';
import { usePaint, type Paint } from '@/lib/paint';
import { AMENITIES, type AmenityCode } from '@/lib/preferences';
import { listSaved, loadSaved, type SavedApartment, type SavedItem } from '@/lib/saved';
import { cn } from '@/lib/utils';
import { betterIndex, partialBasis } from '@/lib/verdict';

// Same labels as score-boards.tsx and analysis-view.tsx.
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

function Mark() {
  return <Icon as={Triangle} size={12} fill="currentColor" />;
}

function RowView({ row: { label, cells, better }, paints }: { row: Row; paints: string[] }) {
  const best = better && betterIndex([cells[0].value, cells[1].value], better);
  return (
    // The label has its own line, so long Slovenian words fit at large text sizes.
    <View className="gap-1 border-t border-border pt-3">
      <Text variant="muted">{label}</Text>
      <View className="flex-row gap-4">
        {cells.map((c, i) => (
          <View key={i} className="flex-1 gap-1.5">
            <View
              accessible
              className="flex-row flex-wrap items-center gap-x-2"
              aria-label={i === best ? t('compare.better', { value: c.text }) : c.text}>
              <Text className={cn('leading-6', i === best && 'font-display')}>{c.text}</Text>
              {i === best && <Mark />}
            </View>
            {better === 'higher' && c.value != null && (
              <View className="h-2.5 overflow-hidden rounded-full bg-accent">
                <View
                  className="h-2.5 rounded-full"
                  style={{ width: `${c.value * 10}%`, backgroundColor: paints[i] }}
                />
              </View>
            )}
            {c.note && <Text variant="muted">{c.note}</Text>}
          </View>
        ))}
      </View>
    </View>
  );
}

/** A picked apartment above its column. */
function ColumnHead({ apartment, paint, outlined }: { apartment: SavedApartment; paint: Paint; outlined: boolean }) {
  const { score } = apartment.analysis.suitability;
  const color = outlined ? undefined : { color: paint.on };
  return (
    <View
      className="flex-1 justify-between gap-1 rounded-xl bg-card p-3"
      style={outlined ? { borderWidth: 4, borderColor: paint.color } : { backgroundColor: paint.color }}>
      <Text className="text-sm font-sans-semibold leading-5" style={color} numberOfLines={3}>
        {apartment.locationLabel}
      </Text>
      <View>
        {score != null && (
          <Text className="font-display text-4xl" style={color} maxFontSizeMultiplier={1.2}>
            {decimal(score, 1)}
          </Text>
        )}
        {apartment.outdated && (
          <Text className="text-sm font-sans-semibold" style={color}>
            {t('saved.outdated')}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function Compare() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<SavedItem[] | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [pair, setPair] = useState<Pair | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved(db).then((list) => {
        setItems(list);
        // With only two there is nothing to pick.
        if (list.length === 2) setSelected(list.map((item) => item.id));
      });
    }, [db]),
  );

  // `items` is in the deps so a focus reload also refreshes the outdated flags.
  useEffect(() => {
    if (selected.length !== 2) return;
    Promise.all(selected.map((id) => loadSaved(db, id))).then(([a, b]) => setPair(a && b ? [a, b] : null));
  }, [db, selected, items]);

  if (items === null) return null;

  const toggle = (id: number) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 2 ? [...s, id] : s));

  if (selected.length === 2 && pair) {
    return (
      <View className="flex-1 bg-background">
        <Comparison ids={selected} pair={pair} />
        {items.length > 2 && (
          <Footer inset={insets.bottom}>
            <Button
              size="lg"
              variant="outline"
              onPress={() => {
                setSelected([]);
                setPair(null);
              }}>
              <Text>{t('compare.change')}</Text>
            </Button>
          </Footer>
        )}
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-3 px-4 pb-8 pt-2">
      {items.length < 2 ? (
        <EmptyState body={t('compare.needTwo', { n: items.length })} />
      ) : (
        <Text className="px-1 pb-1 leading-6 text-muted-foreground">{t('compare.pick')}</Text>
      )}
      {items.length > 1 &&
        items.map((item) => (
          <PickCard key={item.id} item={item} picked={selected.includes(item.id)} onPress={() => toggle(item.id)} />
        ))}
    </ScrollView>
  );
}

function PickCard({ item, picked, onPress }: { item: SavedItem; picked: boolean; onPress: () => void }) {
  const { own } = usePaint(item.id);
  return (
    <PressScale role="checkbox" aria-checked={picked} aria-label={item.locationLabel} onPress={onPress}>
      <View className="min-h-16 flex-row items-center gap-4 rounded-xl p-4" style={{ backgroundColor: own.color }}>
        <View
          className="size-7 items-center justify-center rounded-full border-2"
          style={{ borderColor: own.on, backgroundColor: picked ? own.on : 'transparent' }}>
          {picked && (
            <Animated.View entering={ZoomIn.springify()}>
              <Icon as={Check} size={16} strokeWidth={3.5} color={own.color} />
            </Animated.View>
          )}
        </View>
        <Text className="flex-1 font-sans-semibold leading-5" style={{ color: own.on }}>
          {item.locationLabel}
        </Text>
        {item.suitabilityScore != null && (
          <Text className="font-display text-2xl" style={{ color: own.on }} maxFontSizeMultiplier={1.3}>
            {decimal(item.suitabilityScore, 1)}
          </Text>
        )}
      </View>
    </PressScale>
  );
}

function Comparison({ ids, pair }: { ids: number[]; pair: Pair }) {
  const left = usePaint(ids[0]).own;
  const right = usePaint(ids[1]).own;
  const samePaint = left.color === right.color;
  return (
    // The apartments (child 0) stay in view while the rows scroll.
    <ScrollView className="flex-1" contentContainerClassName="px-4 pb-8" stickyHeaderIndices={[0]}>
      <View className="flex-row gap-3 bg-background pb-3 pt-2">
        <ColumnHead apartment={pair[0]} paint={left} outlined={false} />
        {/* Two apartments can share a paint; then the second is outlined. */}
        <ColumnHead apartment={pair[1]} paint={right} outlined={samePaint} />
      </View>
      <Animated.View entering={FadeInDown.springify()} style={{ gap: 12 }}>
        {buildRows(pair).map((section) => (
          <View key={section.title} className="gap-3 rounded-xl bg-card p-4">
            <Text variant="h4">{section.title}</Text>
            {section.rows.map((r) => (
              <RowView key={r.label} row={r} paints={[left.color, right.color]} />
            ))}
          </View>
        ))}
        <View className="gap-1 px-1 pt-1">
          <View className="flex-row items-center gap-2">
            <Mark />
            <Text variant="muted" className="flex-1">
              {t('compare.legend')}
            </Text>
          </View>
          <Text variant="muted">{t('compare.note')}</Text>
        </View>
      </Animated.View>
    </ScrollView>
  );
}
