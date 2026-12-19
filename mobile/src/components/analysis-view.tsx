import { View } from 'react-native';

import { Collapsible } from '@/components/collapsible';
import { ModelImportance } from '@/components/model-importance';
import { RentRange } from '@/components/rent-range';
import { ScoreBoards } from '@/components/score-boards';
import { Text } from '@/components/ui/text';
import type {
  Apartment,
  AnalyzeResponse,
  Explanation,
  NearbyServicesUnavailableReason,
  ServiceCategory,
  TravelMode,
  TravelTimesUnavailableReason,
} from '@/lib/api';
import { coveredCity } from '@/lib/apartment';
import { destinationCity } from '@/lib/destinations';
import { decimal, duration, euros, signedEuros, t } from '@/lib/i18n';
import type { Paint } from '@/lib/paint';
import type { Preferences } from '@/lib/preferences';
import { rentVerdict } from '@/lib/verdict';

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

const maxContribution = (e: Explanation) =>
  Math.max(1, ...e.contributions.map((c) => Math.abs(c.contributionCents)));

/** Bars grow right when a group raises the estimate and left when it lowers it. */
function Contribution({ cents, max }: { cents: number; max: number }) {
  const width = `${(Math.abs(cents) / max) * 100}%` as const;
  return (
    <View className="h-2 flex-row overflow-hidden rounded-full bg-secondary" aria-hidden>
      <View className="flex-1 items-end">
        {cents < 0 && <View className="h-2 rounded-l-full bg-foreground" style={{ width }} />}
      </View>
      <View className="w-0.5 bg-background" />
      <View className="flex-1">{cents > 0 && <View className="h-2 rounded-r-full bg-foreground" style={{ width }} />}</View>
    </View>
  );
}

/** One Analysis below its score; takes everything as props so a saved Analysis can be shown offline. */
export function AnalysisView({
  apartment,
  analysis,
  preferences,
  paint,
  animate,
}: {
  apartment: Apartment;
  analysis: AnalyzeResponse;
  /** The preferences this Analysis was made with; null when they are no longer known. */
  preferences: Preferences | null;
  paint: { own: Paint; others: Paint[] };
  /** True once, when the Analysis is new. */
  animate: boolean;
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

  const { estimatedRentRange: range, rentDifferenceCents: difference } = analysis;
  const asking = apartment.askingRentCents;
  // Without a range, the difference is the headline itself.
  const verdict = asking != null && range != null ? t(`view.range.${rentVerdict(asking, range)}`) : null;

  return (
    <View className="gap-5">
      <View className="gap-3">
        <ScoreBoards components={suitability.components} paints={paint.others} animate={animate} />
        {unknownAmenities.length > 0 && (
          <Text variant="muted">{t('view.unknownAmenities', { list: unknownAmenities.join(', ') })}</Text>
        )}
      </View>

      <View className="gap-3 rounded-xl bg-card p-4">
        <View className="gap-0.5">
          <Text className="text-lg font-sans-semibold leading-6" role="heading">
            {verdict ?? (difference == null ? t('common.rent') : rentBadge(difference))}
          </Text>
          {verdict != null && difference != null && <Text variant="muted">{rentBadge(difference)}</Text>}
        </View>
        <View className="flex-row flex-wrap justify-between gap-x-6 gap-y-2">
          <View>
            <Text variant="muted">{t('common.askingRent')}</Text>
            <Text className="font-display text-2xl">{asking == null ? t('common.notGiven') : euros(asking)}</Text>
          </View>
          <View className="shrink">
            <Text variant="muted">{t('common.estimatedRent')}</Text>
            {analysis.estimatedRentCents == null ? (
              <Text className="text-sm">{estimateUnavailable}</Text>
            ) : (
              <Text className="font-display text-2xl">{euros(analysis.estimatedRentCents)}</Text>
            )}
          </View>
        </View>
        {range != null &&
          (asking == null ? (
            <Text variant="muted">
              {t('view.likelyRange', { low: euros(range.lowCents), high: euros(range.highCents) })}
            </Text>
          ) : (
            <RentRange askingCents={asking} range={range} color={paint.own.color} />
          ))}
        {analysis.estimatedRentCents != null && apartment.sizeM2 < SMALL_FLAT_M2 && (
          <Text className="text-sm">{t('view.smallFlat', { n: SMALL_FLAT_M2 })}</Text>
        )}
        <Text variant="muted">{t('view.rentBasis')}</Text>
      </View>

      <View>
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
                <Contribution cents={c.contributionCents} max={maxContribution(explanation)} />
              </View>
            ))}
            <View className="flex-row justify-between border-t border-border pt-2">
              <Text className="font-sans-semibold">{t('common.estimatedRent')}</Text>
              <Text className="font-sans-semibold">
                {t('common.perMonth', { value: euros(analysis.estimatedRentCents) })}
              </Text>
            </View>
            <ModelImportance />
          </Collapsible>
        )}
        {analysis.estimatedRentCents != null && explanation != null && <View className="h-px bg-border" />}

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
      </View>

      <View className="gap-1">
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
    </View>
  );
}
