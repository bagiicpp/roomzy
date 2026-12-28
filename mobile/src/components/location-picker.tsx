import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useColorScheme } from 'nativewind';

import { CityNote, PinMap } from '@/components/pin-map';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { SlowNotice } from '@/components/waiting';
import { failureOf, geocode, FIXTURES, type Failure, type GeocodeResult } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { PickedLocation } from '@/lib/apartment';

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 300;
const ZOOM = 0.01;

// Fixtures until the backend is live (api.ts throws without EXPO_PUBLIC_API_URL).
const search = (q: string): Promise<GeocodeResult[]> =>
  process.env.EXPO_PUBLIC_API_URL ? geocode(q) : Promise.resolve(FIXTURES.geocodeResults);

type Props = {
  value: PickedLocation | null;
  onChange: (value: PickedLocation) => void;
  /** The search text is the form's, so that a listing picture can fill it in. */
  query: string;
  onQueryChange: (query: string) => void;
  /** Shown under the search field. */
  note?: React.ReactNode;
  error?: string;
};

export function LocationPicker({ value, onChange, query, onQueryChange, note, error }: Props) {
  const { colorScheme = 'light' } = useColorScheme();
  const { t } = useI18n();
  const [adjusting, setAdjusting] = useState(false);
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [answered, setAnswered] = useState<string | null>(null); // the query results and failed belong to
  const [attempt, setAttempt] = useState(0);

  // Not searching for an empty, short or just-picked address.
  const searching = query.trim().length >= MIN_QUERY_LENGTH && query.trim() !== value?.label;
  const pending = searching && answered !== query.trim();

  useEffect(() => {
    if (!searching) return;
    const q = query.trim();
    let stale = false;
    const timer = setTimeout(() => {
      search(q)
        .then((r) => {
          if (stale) return;
          setFailed(null);
          setResults(r);
          setAnswered(q);
        })
        .catch((error) => {
          if (stale) return;
          setFailed(failureOf(error));
          setResults(null);
          setAnswered(q);
        });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, searching, attempt]);

  function pick({ label, latitude, longitude }: GeocodeResult) {
    onQueryChange(label);
    onChange({ label, latitude, longitude });
  }

  function retry() {
    setAnswered(null);
    setAttempt(attempt + 1);
  }

  return (
    <View className="gap-2">
      <Label nativeID="address">{t('location.address')}</Label>
      <View className="justify-center">
        <Input
          aria-labelledby="address"
          aria-busy={pending}
          className="pr-12"
          placeholder={t('location.search')}
          autoCorrect={false}
          value={query}
          onChangeText={onQueryChange}
        />
        {pending && (
          <View className="absolute right-4" pointerEvents="none">
            <ActivityIndicator className="text-foreground" aria-label={t('location.searching')} />
          </View>
        )}
      </View>
      {note}
      {pending && <SlowNotice />}
      {searching && !pending && failed && (
        <View className="gap-2" role="alert">
          <Text className="text-sm text-destructive">{t(`location.searchFailed.${failed}`)}</Text>
          <Button variant="outline" onPress={retry}>
            <Text>{t('common.retry')}</Text>
          </Button>
        </View>
      )}
      {searching && !pending && results?.length === 0 && <Text variant="muted">{t('location.none')}</Text>}
      {searching && results?.map((r) => (
        <Pressable
          key={`${r.label}${r.latitude}${r.longitude}`}
          role="button"
          aria-label={t('location.use', { label: r.label })}
          onPress={() => pick(r)}
          className="min-h-12 justify-center rounded-md border border-input px-4 py-2 active:bg-accent">
          <Text className="leading-5">{r.label}</Text>
        </Pressable>
      ))}
      {error && <Text className="text-sm text-destructive">{error}</Text>}

      {value && (
        <>
          {/* Only a picture: touches go to the form, so it scrolls. */}
          <View pointerEvents="none" aria-hidden>
            <MapView
              style={{ height: 180, borderRadius: 14, overflow: 'hidden' }}
              userInterfaceStyle={colorScheme}
              region={{ latitude: value.latitude, longitude: value.longitude, latitudeDelta: ZOOM, longitudeDelta: ZOOM }}>
              <Marker coordinate={value} />
            </MapView>
          </View>
          <CityNote latitude={value.latitude} longitude={value.longitude} />
          <Button variant="outline" onPress={() => setAdjusting(true)}>
            <Text>{t('location.adjust')}</Text>
          </Button>
          {adjusting && (
            <PinMap
              start={value}
              onClose={() => setAdjusting(false)}
              onConfirm={(point) => {
                onChange({ ...value, ...point });
                setAdjusting(false);
              }}
            />
          )}
        </>
      )}
    </View>
  );
}
