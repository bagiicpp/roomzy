import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useDeferredValue, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Choice } from '@/components/choice';
import { Hive } from '@/components/hive';
import { Footer, Group } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { getPreferences, savePreferences } from '@/lib/database';
import { destinationCity, DESTINATIONS, type City } from '@/lib/destinations';
import { t } from '@/lib/i18n';
import {
  AMENITIES,
  DEFAULT_WEIGHTS,
  toForm,
  validatePreferences,
  type AmenityCode,
  type PreferencesForm,
} from '@/lib/preferences';

const CITIES = [
  { label: 'Maribor', value: 'Maribor' },
  { label: 'Ljubljana', value: 'Ljubljana' },
] as const satisfies { label: string; value: City }[];

const WEIGHT_LABELS = [
  ['affordability', t('component.affordability')],
  ['location', t('component.location')],
  ['size', t('component.size')],
  ['amenities', t('component.amenities')],
] as const;

export default function PreferencesScreen() {
  const db = useSQLiteContext();
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const [form, setForm] = useState<PreferencesForm>(() => toForm(getPreferences(db)));
  /** Set once the student switches; until then the destination decides. */
  const [city, setCity] = useState<City | null>(null);
  const insets = useSafeAreaInsets();
  const [errors, setErrors] = useState<Partial<Record<'budget' | 'targetSize', string>>>({});

  const [saving, setSaving] = useState(false);

  const shownCity = city ?? (form.destination && destinationCity(form.destination)) ?? 'Maribor';
  // The switch reacts first, the list below follows.
  const listedCity = useDeferredValue(shownCity);

  const update = (patch: Partial<PreferencesForm>) => setForm({ ...form, ...patch });
  const toggleAmenity = (code: AmenityCode) =>
    update({
      amenities: form.amenities.includes(code)
        ? form.amenities.filter((a) => a !== code)
        : [...form.amenities, code],
    });

  async function save() {
    const result = validatePreferences(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await savePreferences(db, result.value);
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      {onboarding && (
        <Stack.Screen
          options={{
            title: '',
            headerBackVisible: false,
            headerRight: () => (
              <Pressable role="button" onPress={() => router.back()} className="min-h-12 justify-center px-2 active:opacity-60">
                <Text className="font-sans-semibold underline">{t('preferences.skip')}</Text>
              </Pressable>
            ),
          }}
        />
      )}
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-4 px-4 pb-8 pt-2"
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
            {errors.budget && <Text className="text-sm text-destructive">{errors.budget}</Text>}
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
            {errors.targetSize && <Text className="text-sm text-destructive">{errors.targetSize}</Text>}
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
            {WEIGHT_LABELS.map(([name, label]) => (
              <Stepper
                key={name}
                label={label}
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
      <Footer inset={insets.bottom}>
        <Button size="lg" onPress={save} loading={saving}>
          <Text>{t('preferences.save')}</Text>
        </Button>
      </Footer>
    </View>
  );
}
