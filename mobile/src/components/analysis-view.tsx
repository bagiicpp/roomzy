import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type {
  Apartment,
  AnalyzeResponse,
  ComponentUnavailableReason,
  Explanation,
  NearbyServicesUnavailableReason,
  ScoreComponentName,
  ServiceCategory,
  TravelMode,
  TravelTimesUnavailableReason,
} from '@/lib/api';
import { t } from '@/lib/i18n';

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
  Size: t('group.size'),
  Rooms: t('group.rooms'),
  Floor: t('group.floor'),
  'Building age': t('group.buildingAge'),
  'Balcony and lift': t('group.balconyAndLift'),
  Location: t('group.location'),
};

/** Whole euros per month; cents are not shown. */
const euros = (cents: number) => `€${Math.round(cents / 100)}`;

/** Whole signed euros, e.g. +€20 or −€56. */
const signedEuros = (cents: number) => `${cents < 0 ? '−' : '+'}€${Math.round(Math.abs(cents) / 100)}`;

function rentBadge(differenceCents: number): string {
  const diff = Math.round(Math.abs(differenceCents) / 100);
  if (diff === 0) return t('view.rentMatches');
  return t(differenceCents > 0 ? 'view.rentAbove' : 'view.rentBelow', { value: euros(Math.abs(differenceCents)) });
}

const maxContribution = (e: Explanation) =>
  Math.max(1, ...e.contributions.map((c) => Math.abs(c.contributionCents)));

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
}: {
  apartment: Apartment;
  analysis: AnalyzeResponse;
}) {
  const { suitability, location, explanation } = analysis;
  const estimateUnavailable =
    analysis.estimateUnavailableReason === 'outside_coverage'
      ? t('view.outsideCoverage')
      : t('view.estimateUnavailable');

  return (
    <View className="gap-4">
      <Section title={t('common.rent')}>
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
        {analysis.rentDifferenceCents != null && (
          <Text className="font-sans-medium">{rentBadge(analysis.rentDifferenceCents)}</Text>
        )}
        <Text variant="muted">{t('common.excludingUtilities')}</Text>
      </Section>

      {analysis.estimatedRentCents != null && explanation != null && (
        <Section title={t('view.whyEstimate')}>
          <Text variant="muted">{t('view.whyBody')}</Text>
          <View className="flex-row justify-between">
            <Text>{t('view.typicalRent')}</Text>
            <Text>{euros(explanation.baseRentCents)}</Text>
          </View>
          {explanation.contributions.map((c) => (
            <View key={c.feature} className="gap-1">
              <View className="flex-row justify-between">
                <Text>{FEATURE_LABELS[c.feature] ?? c.feature}</Text>
                <Text>{signedEuros(c.contributionCents)}</Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-muted">
                <View
                  className={`h-2 rounded-full ${c.contributionCents < 0 ? 'bg-destructive' : 'bg-primary'}`}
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
        </Section>
      )}

      <Section title={t('common.suitabilityScore')}>
        {suitability.score == null ? (
          <Text>{t('view.noScoreComputed')}</Text>
        ) : (
          <Text variant="h3">{t('common.outOf10', { value: suitability.score.toFixed(1) })}</Text>
        )}
        {suitability.components.map((c) => (
          <View key={c.name} className="gap-1">
            <View className="flex-row justify-between">
              <Text>
                {COMPONENT_LABELS[c.name]}{' '}
                <Text variant="muted">({t('view.weight', { n: Math.round(c.weight * 100) })})</Text>
              </Text>
              <Text className={c.value == null ? 'text-muted-foreground' : undefined}>
                {c.value == null
                  ? COMPONENT_UNAVAILABLE[c.unavailableReason ?? 'data_unavailable']
                  : t('common.outOf10', { value: c.value.toFixed(1) })}
              </Text>
            </View>
            {c.value != null && (
              <View className="h-2 overflow-hidden rounded-full bg-muted">
                <View className="h-2 rounded-full bg-primary" style={{ width: `${c.value * 10}%` }} />
              </View>
            )}
          </View>
        ))}
      </Section>

      <Section title={t('view.locationSection')}>
        <Text variant="large">{t('view.travel')}</Text>
        {location.travelTimes == null ? (
          <Text variant="muted">
            {TRAVEL_UNAVAILABLE[location.travelTimesUnavailableReason ?? 'provider_unavailable']}
          </Text>
        ) : (
          location.travelTimes.map((tt) => (
            <View key={tt.mode} className="flex-row justify-between">
              <Text>{MODE_LABELS[tt.mode]}</Text>
              <Text>{t('common.minutes', { n: Math.round(tt.minutes) })}</Text>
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
        {location.attribution.map((line) => (
          <Text key={line} variant="muted">
            {line}
          </Text>
        ))}
      </Section>

      <Text variant="muted">
        {t('view.analyzedAt', { date: new Date(analysis.analyzedAt).toLocaleString() })}
        {analysis.modelVersion != null && t('view.model', { version: analysis.modelVersion })}
      </Text>
    </View>
  );
}
