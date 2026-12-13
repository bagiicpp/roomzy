import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { LocationPicker } from '@/components/location-picker';
import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import {
  EMPTY_FORM,
  loadDraft,
  saveDraft,
  validateApartment,
  type ApartmentErrors,
  type ApartmentForm,
} from '@/lib/apartment';
import { AMENITIES, type AmenityCode } from '@/lib/preferences';
import { cn } from '@/lib/utils';

// balcony and lift are model inputs: asked with "not sure", under "more details".
const DETAIL_CODES: AmenityCode[] = ['balcony', 'lift'];
const CHOICES = [
  { label: 'Yes', value: true },
  { label: 'No', value: false },
  { label: 'Not sure', value: undefined },
] as const;

export default function Analyze() {
  const [form, setForm] = useState<ApartmentForm | null>(null);
  const [errors, setErrors] = useState<ApartmentErrors>({});
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    loadDraft().then(setForm);
  }, []);

  // Autosave every change, so a failed analysis or an app restart loses nothing.
  useEffect(() => {
    if (form) saveDraft(form);
  }, [form]);

  if (!form) return null;

  const update = (patch: Partial<ApartmentForm>) => setForm({ ...form, ...patch });
  const setAmenity = (code: AmenityCode, value: boolean | undefined) => {
    const { [code]: _old, ...rest } = form.amenities;
    update({ amenities: value === undefined ? rest : { ...rest, [code]: value } });
  };

  function submit() {
    const result = validateApartment(form!);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    // Hand-off to #26: POST /analyze with result.value, show the result, and clear the
    // draft on success. The draft stays until then, so a failed analysis loses nothing.
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 p-6"
      keyboardShouldPersistTaps="handled">
      <Text variant="h1" className="font-display text-3xl">
        Analyze an apartment
      </Text>

      <LocationPicker
        key={formKey}
        value={form.location}
        onChange={(location) => update({ location })}
        error={errors.location}
      />

      <View className="gap-2">
        <Label nativeID="rent">Asking rent, € per month</Label>
        <Input
          aria-labelledby="rent"
          keyboardType="number-pad"
          placeholder="Required"
          value={form.askingRent}
          onChangeText={(askingRent) => update({ askingRent })}
        />
        <Text variant="muted">Excluding utilities and deposit.</Text>
        {errors.askingRent && <Text className="text-sm text-destructive">{errors.askingRent}</Text>}
      </View>

      <View className="gap-2">
        <Label nativeID="size">Size, m²</Label>
        <Input
          aria-labelledby="size"
          keyboardType="decimal-pad"
          placeholder="Required"
          value={form.sizeM2}
          onChangeText={(sizeM2) => update({ sizeM2 })}
        />
        {errors.sizeM2 && <Text className="text-sm text-destructive">{errors.sizeM2}</Text>}
      </View>

      <Stepper
        label="Rooms"
        value={form.rooms}
        min={1}
        max={10}
        step={0.5}
        onChange={(rooms) => update({ rooms: rooms! })}
      />

      <View className="gap-4">
        <View className="gap-1">
          <Text variant="h3">More details</Text>
          <Text variant="muted">Optional. More details, more accurate estimate.</Text>
        </View>
        <Stepper
          label="Floor"
          value={form.floor}
          min={0}
          max={50}
          optional
          onChange={(floor) => update({ floor })}
        />
        {errors.floor && <Text className="text-sm text-destructive">{errors.floor}</Text>}
        <Stepper
          label="Building floors"
          value={form.buildingFloors}
          min={1}
          max={50}
          optional
          onChange={(buildingFloors) => update({ buildingFloors })}
        />
        <View className="gap-2">
          <Label nativeID="year">Year built</Label>
          <Input
            aria-labelledby="year"
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Not set"
            value={form.yearBuilt}
            onChangeText={(yearBuilt) => update({ yearBuilt })}
          />
          {errors.yearBuilt && <Text className="text-sm text-destructive">{errors.yearBuilt}</Text>}
        </View>
        {AMENITIES.filter((a) => DETAIL_CODES.includes(a.code)).map(({ code, label }) => (
          <View key={code} role="radiogroup" aria-labelledby={`${code}-label`} className="gap-2">
            <Label nativeID={`${code}-label`}>{label}</Label>
            <View className="flex-row gap-2">
              {CHOICES.map((choice) => {
                const selected = form.amenities[code] === choice.value;
                return (
                  <Pressable
                    key={choice.label}
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${label}: ${choice.label}`}
                    onPress={() => setAmenity(code, choice.value)}
                    className={cn(
                      'rounded-md border border-border bg-card px-3 py-2',
                      selected && 'border-primary bg-accent',
                    )}>
                    <Text className="text-sm">{choice.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <View className="gap-3">
        <Label>Amenities</Label>
        {AMENITIES.filter((a) => !DETAIL_CODES.includes(a.code)).map(({ code, label }) => (
          <View key={code} className="flex-row items-center gap-3">
            <Checkbox
              aria-labelledby={code}
              checked={form.amenities[code] === true}
              onCheckedChange={(checked) => setAmenity(code, checked ? true : undefined)}
            />
            <Label nativeID={code} onPress={() => setAmenity(code, form.amenities[code] ? undefined : true)}>
              {label}
            </Label>
          </View>
        ))}
      </View>

      <Button onPress={submit}>
        <Text>Analyze</Text>
      </Button>
      <Button
        variant="ghost"
        onPress={() => {
          setForm(EMPTY_FORM);
          setErrors({});
          setFormKey(formKey + 1);
        }}>
        <Text>Clear form</Text>
      </Button>
    </ScrollView>
  );
}
