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

const COMPONENT_LABELS: Record<ScoreComponentName, string> = {
  affordability: 'Affordability',
  size: 'Size',
  location: 'Location',
  amenities: 'Amenities',
};
const COMPONENT_UNAVAILABLE: Record<ComponentUnavailableReason, string> = {
  preference_not_set: 'Set in preferences',
  data_unavailable: 'No data',
};
const MODE_LABELS: Record<TravelMode, string> = {
  walk: 'Walk',
  bike: 'Bike',
  transit: 'Public transport',
  car: 'Car',
};
const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  grocery: 'Grocery store',
  transit_stop: 'Public transport stop',
  pharmacy: 'Pharmacy',
  gym: 'Gym',
};
const TRAVEL_UNAVAILABLE: Record<TravelTimesUnavailableReason, string> = {
  destination_not_set: 'Set a destination in preferences to see travel times.',
  provider_unavailable: 'Travel times are temporarily unavailable.',
};
const SERVICES_UNAVAILABLE: Record<NearbyServicesUnavailableReason, string> = {
  provider_unavailable: 'Nearby services are temporarily unavailable.',
};

/** Whole euros per month; cents are not shown. */
const euros = (cents: number) => `€${Math.round(cents / 100)}`;

/** Whole signed euros, e.g. +€20 or −€56. */
const signedEuros = (cents: number) => `${cents < 0 ? '−' : '+'}€${Math.round(Math.abs(cents) / 100)}`;

function rentBadge(differenceCents: number): string {
  const diff = Math.round(Math.abs(differenceCents) / 100);
  if (diff === 0) return 'Asking rent matches the estimate';
  return `Asking rent is ${euros(Math.abs(differenceCents))} ${differenceCents > 0 ? 'above' : 'below'} estimate`;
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
      ? 'Roomzy only estimates rent in Maribor and Ljubljana.'
      : 'The estimate is temporarily unavailable.';

  return (
    <View className="gap-4">
      <Section title="Rent">
        <View className="flex-row gap-4">
          <View className="flex-1 gap-1">
            <Text variant="muted">Asking rent</Text>
            <Text variant="large">
              {apartment.askingRentCents == null
                ? 'Not given'
                : `${euros(apartment.askingRentCents)} / mo`}
            </Text>
          </View>
          <View className="flex-1 gap-1">
            <Text variant="muted">Estimated rent</Text>
            {analysis.estimatedRentCents == null ? (
              <Text className="text-sm">{estimateUnavailable}</Text>
            ) : (
              <Text variant="large">{euros(analysis.estimatedRentCents)} / mo</Text>
            )}
          </View>
        </View>
        {analysis.rentDifferenceCents != null && (
          <Text className="font-sans-medium">{rentBadge(analysis.rentDifferenceCents)}</Text>
        )}
        <Text variant="muted">Excluding utilities and deposit.</Text>
      </Section>

      {analysis.estimatedRentCents != null && explanation != null && (
        <Section title="Why this estimate">
          <Text variant="muted">
            How each factor moved this apartment&apos;s estimated rent. This is not the suitability score.
          </Text>
          <View className="flex-row justify-between">
            <Text>Typical rent for this size in this city</Text>
            <Text>{euros(explanation.baseRentCents)}</Text>
          </View>
          {explanation.contributions.map((c) => (
            <View key={c.feature} className="gap-1">
              <View className="flex-row justify-between">
                <Text>{c.feature}</Text>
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
            <Text className="font-sans-semibold">Estimated rent</Text>
            <Text className="font-sans-semibold">{euros(analysis.estimatedRentCents)} / mo</Text>
          </View>
        </Section>
      )}

      <Section title="Suitability score">
        {suitability.score == null ? (
          <Text>No suitability score could be computed.</Text>
        ) : (
          <Text variant="h3">{suitability.score.toFixed(1)} / 10</Text>
        )}
        {suitability.components.map((c) => (
          <View key={c.name} className="gap-1">
            <View className="flex-row justify-between">
              <Text>
                {COMPONENT_LABELS[c.name]}{' '}
                <Text variant="muted">(weight {Math.round(c.weight * 100)}%)</Text>
              </Text>
              <Text className={c.value == null ? 'text-muted-foreground' : undefined}>
                {c.value == null
                  ? COMPONENT_UNAVAILABLE[c.unavailableReason ?? 'data_unavailable']
                  : `${c.value.toFixed(1)} / 10`}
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

      <Section title="Location and nearby services">
        <Text variant="large">Travel to your destination</Text>
        {location.travelTimes == null ? (
          <Text variant="muted">
            {TRAVEL_UNAVAILABLE[location.travelTimesUnavailableReason ?? 'provider_unavailable']}
          </Text>
        ) : (
          location.travelTimes.map((t) => (
            <View key={t.mode} className="flex-row justify-between">
              <Text>{MODE_LABELS[t.mode]}</Text>
              <Text>{Math.round(t.minutes)} min</Text>
            </View>
          ))
        )}
        <Text variant="large">Nearby services</Text>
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
                <Text>{s.count === 0 ? 'None within 1 km' : `${s.count} within 1 km`}</Text>
              </View>
              {s.count > 0 && (s.nearestName != null || s.nearestDistanceM != null) && (
                <Text variant="muted">
                  Nearest: {[s.nearestName, s.nearestDistanceM != null && `${Math.round(s.nearestDistanceM)} m walk`]
                    .filter(Boolean)
                    .join(', ')}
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
        Analyzed {new Date(analysis.analyzedAt).toLocaleString()}
        {analysis.modelVersion != null && ` · Model ${analysis.modelVersion}`}
      </Text>
    </View>
  );
}
