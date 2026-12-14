import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { getPreferences, savePreferences } from '@/lib/database';
import { DESTINATIONS } from '@/lib/destinations';
import {
  AMENITIES,
  DEFAULT_WEIGHTS,
  toForm,
  validatePreferences,
  type AmenityCode,
  type PreferencesForm,
} from '@/lib/preferences';
import { cn } from '@/lib/utils';

const WEIGHT_LABELS = [
  ['affordability', 'Affordability'],
  ['location', 'Location'],
  ['size', 'Size'],
  ['amenities', 'Amenities'],
] as const;

export default function PreferencesScreen() {
  const db = useSQLiteContext();
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const [form, setForm] = useState<PreferencesForm | null>(null);
  const [errors, setErrors] = useState<Partial<Record<'budget' | 'targetSize', string>>>({});

  useEffect(() => {
    getPreferences(db).then((p) => setForm(toForm(p)));
  }, [db]);

  if (!form) return null;

  const update = (patch: Partial<PreferencesForm>) => setForm({ ...form, ...patch });
  const toggleAmenity = (code: AmenityCode) =>
    update({
      amenities: form.amenities.includes(code)
        ? form.amenities.filter((a) => a !== code)
        : [...form.amenities, code],
    });

  async function save() {
    const result = validatePreferences(form!);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    await savePreferences(db, result.value);
    router.back();
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-6 p-6">
      {onboarding && (
        <View className="gap-2">
          <Text className="font-display text-3xl" role="heading">
            Welcome to Roomzy
          </Text>
          <Text variant="muted">
            Tell us what you are looking for to get a suitability score. Every field is optional,
            and you can change them later.
          </Text>
        </View>
      )}
      <View className="gap-2">
        <Label nativeID="budget">Rent budget, € per month</Label>
        <Input
          aria-labelledby="budget"
          keyboardType="number-pad"
          placeholder="Not set"
          value={form.budget}
          onChangeText={(budget) => update({ budget })}
        />
        <Text variant="muted">Excluding utilities and deposit.</Text>
        {errors.budget && <Text className="text-sm text-destructive">{errors.budget}</Text>}
      </View>

      <View className="gap-2">
        <Label nativeID="size">Target size, m²</Label>
        <Input
          aria-labelledby="size"
          keyboardType="decimal-pad"
          placeholder="Not set"
          value={form.targetSize}
          onChangeText={(targetSize) => update({ targetSize })}
        />
        {errors.targetSize && <Text className="text-sm text-destructive">{errors.targetSize}</Text>}
      </View>

      <View className="gap-2">
        <Label>Destination</Label>
        {Object.entries(DESTINATIONS).map(([city, places]) => (
          <View key={city} className="gap-2">
            <Text variant="muted">{city}</Text>
            {places.map((place) => {
              const selected = form.destination?.label === place.label;
              return (
                <Pressable
                  key={place.label}
                  role="radio"
                  aria-checked={selected}
                  onPress={() => update({ destination: selected ? null : place })}
                  className={cn(
                    'min-h-11 justify-center rounded-md border border-border bg-card px-3 py-2',
                    selected && 'border-primary bg-accent',
                  )}>
                  <Text className="text-sm">{place.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View className="gap-3">
        <Label>Desired amenities</Label>
        {AMENITIES.map(({ code, label }) => (
          <View key={code} className="min-h-11 flex-row items-center gap-3">
            <Checkbox
              aria-labelledby={code}
              checked={form.amenities.includes(code)}
              onCheckedChange={() => toggleAmenity(code)}
            />
            <Label nativeID={code} onPress={() => toggleAmenity(code)}>
              {label}
            </Label>
          </View>
        ))}
      </View>

      <View className="gap-3">
        <Label>Score weights</Label>
        <Text variant="muted">
          How much each part counts toward the suitability score. They are relative, so they
          need not add up to 100.
        </Text>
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
          <Text>Reset to defaults</Text>
        </Button>
      </View>

      <Button onPress={save}>
        <Text>Save preferences</Text>
      </Button>
      {onboarding && (
        <Button variant="ghost" onPress={() => router.back()}>
          <Text>Skip for now</Text>
        </Button>
      )}
    </ScrollView>
  );
}
