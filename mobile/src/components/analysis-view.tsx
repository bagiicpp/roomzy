import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type {
  Apartment,
  AnalyzeResponse,
  ComponentUnavailableReason,
  Explanation,
  NearbyServicesUnavailableReason,
  ScoreComponentName,
  ServiceCategory,
  Suitability,
  TravelMode,
  TravelTimesUnavailableReason,
} from '@/lib/api';
import { coveredCity } from '@/lib/apartment';
import { destinationCity } from '@/lib/destinations';
import { decimal, duration, euros, signedEuros, t } from '@/lib/i18n';
import type { Preferences } from '@/lib/preferences';
import { cn } from '@/lib/utils';
import { partialBasis, rentVerdict, scoreVerdict } from '@/lib/verdict';

const COMPONENT_LABELS: Record<ScoreComponentName, string> = {
  affordability: t('component.affordability'),
  size: t('component.size'),
  location: t('component.location'),
  amenities: t('component.amenities'),
};
const COMPONENT_UNAVAILABLE: Record<ComponentUnavailableReason, string> = {
  preference_not_set: t('unavailable.preference_not_set'),
  data_unavailable: t('unavailable.data_unavailable'),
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
const TRAVEL_UNAVAILABLE: Record<TravelTimesUnavailableReason, string> = {
  destination_not_set: t('unavailable.destination_not_set'),
  provider_unavailable: t('unavailable.travel_provider_unavailable'),
};
const SERVICES_UNAVAILABLE: Record<NearbyServicesUnavailableReason, string> = {
  provider_unavailable: t('unavailable.services_provider_unavailable'),
};
// The backend sends these English group names (EXPLANATION_GROUPS); unknown names are shown as sent.
const FEATURE_LABELS: Record<string, string> = {
  Size: t('view.sizeEffect'),
  Rooms: t('group.rooms'),
  Floor: t('group.floor'),
  'Building age': t('group.buildingAge'),
  'Balcony and lift': t('group.balconyAndLift'),
  Location: t('group.location'),
};

// Below this the model is less precise (documentation/MODEL-CARD.md).
const SMALL_FLAT_M2 = 35;

function rentBadge(differenceCents: number): string {
  const diff = Math.round(Math.abs(differenceCents) / 100);
  if (diff === 0) return t('view.rentMatches');
  return t(differenceCents > 0 ? 'view.rentAbove' : 'view.rentBelow', { value: euros(Math.abs(differenceCents)) });
}

const TONES = {
  warning: { tag: 'bg-warning-soft', dot: 'bg-warning', text: 'text-warning' },
  success: { tag: 'bg-success-soft', dot: 'bg-success', text: 'text-success' },
  info: { tag: 'bg-info-soft', dot: 'bg-info', text: 'text-info' },
};

function StatusTag({ tone, label }: { tone: keyof typeof TONES; label: string }) {
  return (
    <View className={cn('flex-row items-center gap-2 self-start rounded-full px-3 py-1', TONES[tone].tag)}>
      <View className={cn('size-2 rounded-full', TONES[tone].dot)} />
      <Text className={cn('shrink font-sans-medium', TONES[tone].text)}>{label}</Text>
    </View>
  );
}

const VERDICT_TONES = { above: 'warning', within: 'success', below: 'info' } as const;

/** Against the likely range; without a range, against the estimate itself. */
function RentTag({ askingCents, analysis }: { askingCents: number; analysis: AnalyzeResponse }) {
  const { estimatedRentRange: range, rentDifferenceCents: difference } = analysis;
  if (difference == null) return null;
  if (range == null) {
    const euroDifference = Math.round(difference / 100);
    const tone = euroDifference > 0 ? 'warning' : euroDifference < 0 ? 'info' : 'success';
    return <StatusTag tone={tone} label={rentBadge(difference)} />;
  }
  const verdict = rentVerdict(askingCents, range);
  return (
    <View className="gap-1">
      <StatusTag tone={VERDICT_TONES[verdict]} label={t(`view.range.${verdict}`)} />
      <Text variant="muted">{rentBadge(difference)}</Text>
    </View>
  );
}

const maxContribution = (e: Explanation) =>
  Math.max(1, ...e.contributions.map((c) => Math.abs(c.contributionCents)));

/** A Section whose content is hidden until its title is tapped. */
function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="rounded-xl border border-border bg-card">
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        className="min-h-11 flex-row items-center justify-between gap-3 p-4">
        <Text variant="large" className="flex-1">
          {title}
        </Text>
        <Icon as={open ? ChevronDown : ChevronRight} size={20} className="text-muted-foreground" />
      </Pressable>
      {open && <View className="gap-3 px-4 pb-4">{children}</View>}
    </View>
  );
}

const RING_SIZE = 88;
const RING_STROKE = 6;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
// --ink-accent in global.css, the same in light and dark.
const RING_COLOR = '#F5E4DC';

function ScoreRing({ score }: { score: number }) {
  const circle = { cx: RING_SIZE / 2, cy: RING_SIZE / 2, r: RING_RADIUS, strokeWidth: RING_STROKE, fill: 'none' };
  return (
    <View className="items-center justify-center" style={{ width: RING_SIZE, height: RING_SIZE }}>
      <Svg width={RING_SIZE} height={RING_SIZE} style={{ position: 'absolute' }} aria-hidden>
        <Circle {...circle} stroke={RING_COLOR} strokeOpacity={0.2} />
        <Circle
          {...circle}
          stroke={RING_COLOR}
          strokeDasharray={[(score / 10) * RING_LENGTH, RING_LENGTH]}
          transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
        />
      </Svg>
      {/* Larger text would not fit inside the ring. */}
      <Text
        className="font-display text-3xl text-ink-foreground"
        maxFontSizeMultiplier={1.2}
        aria-label={t('common.outOf10', { value: decimal(score, 1) })}>
        {decimal(score, 1)}
      </Text>
    </View>
  );
}

function ScoreCard({ suitability, unknownAmenities }: { suitability: Suitability; unknownAmenities: string[] }) {
  const { score, components } = suitability;
  const partial = partialBasis(suitability);
  return (
    <View className="gap-4 rounded-xl bg-ink p-4">
      <View className="flex-row items-center gap-4">
        {score != null && <ScoreRing score={score} />}
        <View className="flex-1 gap-1">
          <Text className="text-sm font-sans-semibold text-ink-foreground" role="heading">
            {t('common.suitabilityScore')}
          </Text>
          <Text variant="large" className="text-ink-foreground">
            {score == null ? t('view.noScoreComputed') : t(`view.fit.${scoreVerdict(score)}`)}
          </Text>
          {score != null && partial && <Text className="text-sm text-ink-foreground">{t('common.basedOn', partial)}</Text>}
        </View>
      </View>
      {components.map((c) => (
        <View key={c.name} className="gap-1">
          <View className="flex-row justify-between gap-4">
            <Text className="flex-1 text-ink-foreground">
              {COMPONENT_LABELS[c.name]}{' '}
              <Text className="text-sm text-ink-foreground/70">
                ({t('view.weight', { n: Math.round(c.weight * 100) })})
              </Text>
            </Text>
            <Text className={c.value == null ? 'text-ink-foreground/70' : 'text-ink-foreground'}>
              {c.value == null
                ? COMPONENT_UNAVAILABLE[c.unavailableReason ?? 'data_unavailable']
                : t('common.outOf10', { value: decimal(c.value, 1) })}
            </Text>
          </View>
          {c.value != null && (
            <View className="h-2 overflow-hidden rounded-full bg-ink-foreground/20">
              <View className="h-2 rounded-full bg-ink-accent" style={{ width: `${c.value * 10}%` }} />
            </View>
          )}
          {c.name === 'amenities' && unknownAmenities.length > 0 && (
            <Text className="text-sm text-ink-foreground">
              {t('view.unknownAmenities', { list: unknownAmenities.join(', ') })}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-4">
      <Text variant="h4">{title}</Text>
      {children}
    </View>
  );
}

/** Shows one Analysis; takes everything as props so a saved Analysis can be shown offline. */
export function AnalysisView({
  apartment,
  analysis,
  preferences,
}: {
  apartment: Apartment;
  analysis: AnalyzeResponse;
  /** The preferences this Analysis was made with; null when they are no longer known. */
  preferences: Preferences | null;
}) {
  const { suitability, location, explanation } = analysis;
  const unknownAmenities = (preferences?.amenities ?? [])
    .filter((code) => apartment.amenities?.[code] === undefined)
    .map((code) => t(`amenity.${code}`));
  const apartmentCity = coveredCity(apartment.latitude, apartment.longitude);
  const goalCity = preferences?.destination ? destinationCity(preferences.destination) : null;
  const otherCity = apartmentCity && goalCity !== apartmentCity ? goalCity : null;
  const estimateUnavailable =
    analysis.estimateUnavailableReason === 'outside_coverage'
      ? t('view.outsideCoverage')
      : t('view.estimateUnavailable');

  return (
    <View className="gap-4">
      <Section title={t('common.rent')}>
        {apartment.askingRentCents != null && <RentTag askingCents={apartment.askingRentCents} analysis={analysis} />}
        <View className="flex-row gap-4">
          <View className="flex-1 gap-1">
            <Text variant="muted">{t('common.askingRent')}</Text>
            <Text variant="large">
              {apartment.askingRentCents == null
                ? t('common.notGiven')
                : t('common.perMonth', { value: euros(apartment.askingRentCents) })}
            </Text>
          </View>
          <View className="flex-1 gap-1">
            <Text variant="muted">{t('common.estimatedRent')}</Text>
            {analysis.estimatedRentCents == null ? (
              <Text className="text-sm">{estimateUnavailable}</Text>
            ) : (
              <Text variant="large">{t('common.perMonth', { value: euros(analysis.estimatedRentCents) })}</Text>
            )}
            {analysis.estimatedRentCents != null && analysis.estimatedRentRange != null && (
              <Text variant="muted">
                {t('view.likelyRange', {
                  low: euros(analysis.estimatedRentRange.lowCents),
                  high: euros(analysis.estimatedRentRange.highCents),
                })}
              </Text>
            )}
          </View>
        </View>
        {analysis.estimatedRentCents != null && apartment.sizeM2 < SMALL_FLAT_M2 && (
          <Text className="text-sm">{t('view.smallFlat', { n: SMALL_FLAT_M2 })}</Text>
        )}
        <Text variant="muted">{t('common.excludingUtilities')}</Text>
      </Section>

      <ScoreCard suitability={suitability} unknownAmenities={unknownAmenities} />

      {analysis.estimatedRentCents != null && explanation != null && (
        <Collapsible title={t('view.whyEstimate')}>
          <Text variant="muted">{t('view.whyBody')}</Text>
          <View className="flex-row justify-between gap-4">
            <Text className="flex-1">{t('view.startingPoint', { size: decimal(apartment.sizeM2) })}</Text>
            <Text>{euros(explanation.baseRentCents)}</Text>
          </View>
          {explanation.contributions.map((c) => (
            <View key={c.feature} className="gap-1">
              <View className="flex-row justify-between gap-4">
                <Text className="flex-1">{FEATURE_LABELS[c.feature] ?? c.feature}</Text>
                <Text>{signedEuros(c.contributionCents)}</Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-muted">
                <View
                  className={`h-2 rounded-full ${c.contributionCents < 0 ? 'bg-info' : 'bg-warning'}`}
                  style={{
                    width: `${(Math.abs(c.contributionCents) / maxContribution(explanation)) * 100}%`,
                  }}
                />
              </View>
            </View>
          ))}
          <View className="flex-row justify-between border-t border-border pt-2">
            <Text className="font-sans-semibold">{t('common.estimatedRent')}</Text>
            <Text className="font-sans-semibold">
              {t('common.perMonth', { value: euros(analysis.estimatedRentCents) })}
            </Text>
          </View>
        </Collapsible>
      )}

      <Collapsible title={t('view.locationSection')}>
        <Text variant="large">{t('view.travel')}</Text>
        {otherCity && <Text>{t('view.otherCity', { city: otherCity })}</Text>}
        {location.travelTimes == null ? (
          <Text variant="muted">
            {TRAVEL_UNAVAILABLE[location.travelTimesUnavailableReason ?? 'provider_unavailable']}
          </Text>
        ) : (
          location.travelTimes.map((tt) => (
            <View key={tt.mode} className="flex-row justify-between">
              <Text>{MODE_LABELS[tt.mode]}</Text>
              <Text>{duration(tt.minutes)}</Text>
            </View>
          ))
        )}
        <Text variant="large">{t('view.nearby')}</Text>
        {location.nearbyServices == null ? (
          <Text variant="muted">
            {
              SERVICES_UNAVAILABLE[
                location.nearbyServicesUnavailableReason ?? 'provider_unavailable'
              ]
            }
          </Text>
        ) : (
          location.nearbyServices.map((s) => (
            <View key={s.category} className="gap-0.5">
              <View className="flex-row justify-between">
                <Text>{CATEGORY_LABELS[s.category]}</Text>
                <Text>{s.count === 0 ? t('view.noneWithinKm') : t('compare.withinKm', { n: s.count })}</Text>
              </View>
              {s.count > 0 && (s.nearestName != null || s.nearestDistanceM != null) && (
                <Text variant="muted">
                  {t('view.nearest', {
                    value: [
                      s.nearestName,
                      s.nearestDistanceM != null && t('view.walkMeters', { n: Math.round(s.nearestDistanceM) }),
                    ]
                      .filter(Boolean)
                      .join(', '),
                  })}
                </Text>
              )}
            </View>
          ))
        )}
      </Collapsible>

      <Text variant="muted">
        {t('view.analyzedAt', { date: new Date(analysis.analyzedAt).toLocaleString() })}
        {analysis.modelVersion != null && t('view.model', { version: analysis.modelVersion })}
      </Text>
      {/* Always visible: the score above uses this data too. */}
      {location.attribution.map((line) => (
        <Text key={line} variant="muted">
          {line}
        </Text>
      ))}
    </View>
  );
}
