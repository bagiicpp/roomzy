import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check } from 'lucide-react-native';
import { useCallback, useDeferredValue, useState } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Choice } from '@/components/choice';
import { Hive } from '@/components/hive';
import { Footer, Group } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { getPreferences, savePreferences } from '@/lib/database';
import { destinationCity, DESTINATIONS, type City } from '@/lib/destinations';
import { useI18n, type Message } from '@/lib/i18n';
import {
  AMENITIES,
  DEFAULT_WEIGHTS,
  samePreferences,
  toForm,
  validatePreferences,
  type AmenityCode,
  type PreferencesForm as Fields,
} from '@/lib/preferences';
import { cn } from '@/lib/utils';

const CITIES = [
  { label: 'Maribor', value: 'Maribor' },
  { label: 'Ljubljana', value: 'Ljubljana' },
] as const satisfies { label: string; value: City }[];

/** The preferences form, shared by the Preferences tab and the first-launch welcome. */
export function PreferencesForm({ onboarding = false }: { onboarding?: boolean }) {
  const db = useSQLiteContext();
  const { t, decimal } = useI18n();
  const [saved, setSaved] = useState(() => getPreferences(db));
  /** Only what the student changed, so the rest follows the saved values and the language. */
  const [edits, setEdits] = useState<Partial<Fields>>({});
  const form = { ...toForm(saved, decimal), ...edits };
  const result = validatePreferences(form);
  const changed = !result.ok || !samePreferences(result.value, saved);
  /** Set once the student switches; until then the destination decides. */
  const [city, setCity] = useState<City | null>(null);
  const insets = useSafeAreaInsets();
  const [errors, setErrors] = useState<Partial<Record<'budget' | 'targetSize', Message>>>({});

  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // The welcome screen may have saved while this tab was behind it.
  useFocusEffect(
    useCallback(() => {
      setSaved(getPreferences(db));
      return () => setJustSaved(false);
    }, [db]),
  );

  const shownCity = city ?? (form.destination && destinationCity(form.destination)) ?? 'Maribor';
  // The switch reacts first, the list below follows.
  const listedCity = useDeferredValue(shownCity);

  const update = (patch: Partial<Fields>) => {
    setEdits({ ...edits, ...patch });
    setJustSaved(false);
  };
  const toggleAmenity = (code: AmenityCode) =>
    update({
      amenities: form.amenities.includes(code)
        ? form.amenities.filter((a) => a !== code)
        : [...form.amenities, code],
    });

  async function save() {
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await savePreferences(db, result.value);
      if (onboarding) {
        router.back();
        return;
      }
      setSaved(result.value);
      setEdits({});
      setJustSaved(true);
      AccessibilityInfo.announceForAccessibility(t('preferences.saved'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName={cn('gap-4 px-4 pb-8', onboarding ? 'pt-2' : 'pt-4')}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled">
        {onboarding && (
          <View className="gap-2 px-1 pb-2">
            <Hive height={64} />
            <Text variant="h1" className="pt-3">
              {t('preferences.welcome')}
            </Text>
            <Text className="leading-6 text-muted-foreground">{t('preferences.welcomeBody')}</Text>
          </View>
        )}
        {!onboarding && (
          <Text variant="h1" className="px-1 pb-1">
            {t('screen.preferences')}
          </Text>
        )}
        <Group>
          <View className="gap-2">
            <Label nativeID="budget">{t('preferences.budgetLabel')}</Label>
            <Input
              aria-labelledby="budget"
              keyboardType="number-pad"
              placeholder={t('common.notSet')}
              value={form.budget}
              onChangeText={(budget) => update({ budget })}
            />
            <Text variant="muted">{t('common.excludingUtilities')}</Text>
            {errors.budget && <Text className="text-sm text-destructive">{t(...errors.budget)}</Text>}
          </View>
          <View className="gap-2">
            <Label nativeID="size">{t('preferences.targetSizeLabel')}</Label>
            <Input
              aria-labelledby="size"
              keyboardType="decimal-pad"
              placeholder={t('common.notSet')}
              value={form.targetSize}
              onChangeText={(targetSize) => update({ targetSize })}
            />
            {errors.targetSize && <Text className="text-sm text-destructive">{t(...errors.targetSize)}</Text>}
          </View>
        </Group>

        <Group>
          <View className="gap-2">
            <Label>{t('common.destination')}</Label>
            <Segmented
              label={t('common.destination')}
              options={CITIES}
              value={shownCity}
              onChange={setCity}
            />
            {DESTINATIONS[listedCity].map((place) => {
              const selected = form.destination?.label === place.label;
              return (
                <Choice
                  key={place.label}
                  role="radio"
                  label={place.label}
                  selected={selected}
                  onPress={() => update({ destination: selected ? null : place })}
                />
              );
            })}
          </View>
        </Group>

        <Group>
          <View className="gap-2">
            <Label>{t('preferences.desiredAmenities')}</Label>
            {AMENITIES.map(({ code }) => (
              <Choice
                key={code}
                role="checkbox"
                label={t(`amenity.${code}`)}
                selected={form.amenities.includes(code)}
                onPress={() => toggleAmenity(code)}
              />
            ))}
          </View>
        </Group>

        {/* Left for later on first launch; the defaults are saved. */}
        {!onboarding && (
          <Group>
            <View className="gap-1">
              <Label>{t('preferences.weights')}</Label>
              <Text variant="muted">{t('preferences.weightsHint')}</Text>
            </View>
            {(Object.keys(DEFAULT_WEIGHTS) as (keyof typeof DEFAULT_WEIGHTS)[]).map((name) => (
              <Stepper
                key={name}
                label={t(`component.${name}`)}
                value={form.weights[name]}
                min={0}
                max={100}
                step={10}
                onChange={(v) => update({ weights: { ...form.weights, [name]: v ?? 0 } })}
              />
            ))}
            <Button variant="outline" onPress={() => update({ weights: DEFAULT_WEIGHTS })}>
              <Text>{t('preferences.reset')}</Text>
            </Button>
          </Group>
        )}
      </ScrollView>
      {/* The tab bar already covers the bottom inset. */}
      <Footer inset={onboarding ? insets.bottom : 0}>
        {justSaved && !changed && (
          <View className="flex-row items-center justify-center gap-2">
            <Icon as={Check} size={22} strokeWidth={3} className="text-success" />
            <Text className="font-sans-semibold">{t('preferences.saved')}</Text>
          </View>
        )}
        <Button size="lg" onPress={save} loading={saving} disabled={!changed}>
          <Text>{t('preferences.save')}</Text>
        </Button>
      </Footer>
    </View>
  );
}
