import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import MapView, { Marker, type LatLng } from 'react-native-maps';
import { useColorScheme } from 'nativewind';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { geocode, FIXTURES, type GeocodeResult } from '@/lib/api';
import { t } from '@/lib/i18n';
import { coveredCity, type PickedLocation } from '@/lib/apartment';

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 300;
const ZOOM = 0.01;

// Fixtures until the backend is live (api.ts throws without EXPO_PUBLIC_API_URL).
const search = (q: string): Promise<GeocodeResult[]> =>
  process.env.EXPO_PUBLIC_API_URL ? geocode(q) : Promise.resolve(FIXTURES.geocodeResults);

type Props = {
  value: PickedLocation | null;
  onChange: (value: PickedLocation) => void;
  error?: string;
};

export function LocationPicker({ value, onChange, error }: Props) {
  const { colorScheme = 'light' } = useColorScheme();
  const map = useRef<MapView>(null);
  const [query, setQuery] = useState(value?.label ?? '');
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Not searching for an empty, short or just-picked address.
  const searching = query.trim().length >= MIN_QUERY_LENGTH && query.trim() !== value?.label;

  useEffect(() => {
    if (!searching) return;
    const q = query.trim();
    let stale = false;
    const timer = setTimeout(() => {
      search(q)
        .then((r) => {
          if (stale) return;
          setFailed(false);
          setResults(r);
        })
        .catch(() => {
          if (stale) return;
          setFailed(true);
          setResults(null);
        });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, searching]);

  function pick({ label, latitude, longitude }: GeocodeResult) {
    onChange({ label, latitude, longitude });
    setQuery(label);
    map.current?.animateToRegion({ latitude, longitude, latitudeDelta: ZOOM, longitudeDelta: ZOOM });
  }

  const movePin = ({ latitude, longitude }: LatLng) => value && onChange({ ...value, latitude, longitude });
  const city = value && coveredCity(value.latitude, value.longitude);

  return (
    <View className="gap-2">
      <Label nativeID="address">{t('location.address')}</Label>
      <Input
        aria-labelledby="address"
        placeholder={t('location.search')}
        autoCorrect={false}
        value={query}
        onChangeText={setQuery}
      />
      {searching && failed && (
        <Text className="text-sm text-destructive">
          {t('location.searchFailed')}
        </Text>
      )}
      {searching && results?.length === 0 && <Text variant="muted">{t('location.none')}</Text>}
      {searching && results?.map((r) => (
        <Pressable
          key={`${r.label}${r.latitude}${r.longitude}`}
          role="button"
          aria-label={t('location.use', { label: r.label })}
          onPress={() => pick(r)}
          className="min-h-11 justify-center rounded-md border border-border bg-card px-3 py-2 active:bg-accent">
          <Text className="text-sm">{r.label}</Text>
        </Pressable>
      ))}
      {error && <Text className="text-sm text-destructive">{error}</Text>}

      {value && (
        <>
          <MapView
            ref={map}
            style={{ height: 240, borderRadius: 8 }}
            userInterfaceStyle={colorScheme}
            initialRegion={{ ...value, latitudeDelta: ZOOM, longitudeDelta: ZOOM }}
            onPress={(e) => movePin(e.nativeEvent.coordinate)}
            accessibilityLabel={t('location.mapLabel')}>
            <Marker
              draggable
              title={t('location.marker')}
              coordinate={value}
              onDragEnd={(e) => movePin(e.nativeEvent.coordinate)}
            />
          </MapView>
          <Text variant="muted">{t('location.hint')}</Text>
          {city ? (
            <Text className="text-sm" aria-live="polite">
              {t('location.city', { city })}
            </Text>
          ) : (
            <View className="rounded-md border border-border bg-accent p-3" aria-live="polite">
              <Text className="text-sm">
                {t('location.outside')}
              </Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}
