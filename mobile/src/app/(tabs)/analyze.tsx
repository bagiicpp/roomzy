import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { AnalysisView } from '@/components/analysis-view';
import { LocationPicker } from '@/components/location-picker';
import { ModelImportance } from '@/components/model-importance';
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
import { analyze, type AnalyzeResponse, type Apartment } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { AMENITIES, type AmenityCode } from '@/lib/preferences';
import { t } from '@/lib/i18n';
import { saveApartment } from '@/lib/saved';
import { cn } from '@/lib/utils';

// balcony and lift are model inputs: asked with "not sure", under "more details".
const DETAIL_CODES: AmenityCode[] = ['balcony', 'lift'];
const CHOICES = [
  { label: t('common.yes'), value: true },
  { label: t('common.no'), value: false },
  { label: t('common.notSure'), value: undefined },
] as const;

export default function Analyze() {
  const db = useSQLiteContext();
  const [form, setForm] = useState<ApartmentForm | null>(null);
  const [errors, setErrors] = useState<ApartmentErrors>({});
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shown, setShown] = useState<{
    apartment: Apartment;
    locationLabel: string;
    analysis: AnalyzeResponse;
    preferencesRevision: number | null;
    saved: boolean;
  } | null>(null);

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

  async function submit() {
    if (loading) return;
    const result = validateApartment(form!);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setFailed(false);
    setLoading(true);
    try {
      const preferences = await getPreferences(db);
      const preferencesRevision = await getPreferencesRevision(db);
      const analysis = await analyze({ apartment: result.value, preferences });
      setShown({
        apartment: result.value,
        locationLabel: form!.location!.label,
        analysis,
        preferencesRevision,
        saved: false,
      });
      // Clear the stored draft but keep the form in state, so Edit still has the input.
      saveDraft(EMPTY_FORM);
    } catch {
      setFailed(true); // the draft stays, so the student can retry
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!shown || saving) return;
    setSaving(true);
    try {
      await saveApartment(db, shown.apartment, shown.locationLabel, shown.analysis, shown.preferencesRevision);
      setShown({ ...shown, saved: true });
    } catch {
      Alert.alert(t('analyze.saveFailedTitle'), t('analyze.saveFailedBody'));
    } finally {
      setSaving(false);
    }
  }

  if (shown) {
    return (
      <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-6 p-6">
        <Text variant="h1" className="font-display text-3xl">
          {t('common.analysis')}
        </Text>
        <AnalysisView apartment={shown.apartment} analysis={shown.analysis} />
        {shown.analysis.explanation && <ModelImportance />}
        <Button onPress={save} disabled={saving || shown.saved}>
          <Text>{shown.saved ? t('analyze.saved') : t('analyze.save')}</Text>
        </Button>
        <View className="flex-row gap-3">
          <Button variant="outline" className="flex-1" onPress={() => setShown(null)}>
            <Text>{t('analyze.edit')}</Text>
          </Button>
          <Button
            className="flex-1"
            onPress={() => {
              setShown(null);
              setForm(EMPTY_FORM);
              setFormKey(formKey + 1);
            }}>
            <Text>{t('analyze.another')}</Text>
          </Button>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 p-6"
      keyboardShouldPersistTaps="handled">
      <Text variant="h1" className="font-display text-3xl">
        {t('common.analyzeApartment')}
      </Text>

      <LocationPicker
        key={formKey}
        value={form.location}
        onChange={(location) => update({ location })}
        error={errors.location}
      />

      <View className="gap-2">
        <Label nativeID="rent">{t('analyze.askingRentLabel')}</Label>
        <Input
          aria-labelledby="rent"
          keyboardType="number-pad"
          placeholder={t('common.required')}
          value={form.askingRent}
          onChangeText={(askingRent) => update({ askingRent })}
        />
        <Text variant="muted">{t('common.excludingUtilities')}</Text>
        {errors.askingRent && <Text className="text-sm text-destructive">{errors.askingRent}</Text>}
      </View>

      <View className="gap-2">
        <Label nativeID="size">{t('analyze.sizeLabel')}</Label>
        <Input
          aria-labelledby="size"
          keyboardType="decimal-pad"
          placeholder={t('common.required')}
          value={form.sizeM2}
          onChangeText={(sizeM2) => update({ sizeM2 })}
        />
        {errors.sizeM2 && <Text className="text-sm text-destructive">{errors.sizeM2}</Text>}
      </View>

      <Stepper
        label={t('common.rooms')}
        value={form.rooms}
        min={1}
        max={10}
        step={0.5}
        onChange={(rooms) => update({ rooms: rooms! })}
      />

      <View className="gap-4">
        <View className="gap-1">
          <Text variant="h3">{t('analyze.moreDetails')}</Text>
          <Text variant="muted">{t('analyze.moreDetailsHint')}</Text>
        </View>
        <Stepper
          label={t('common.floor')}
          value={form.floor}
          min={0}
          max={50}
          optional
          onChange={(floor) => update({ floor })}
        />
        {errors.floor && <Text className="text-sm text-destructive">{errors.floor}</Text>}
        <Stepper
          label={t('common.buildingFloors')}
          value={form.buildingFloors}
          min={1}
          max={50}
          optional
          onChange={(buildingFloors) => update({ buildingFloors })}
        />
        <View className="gap-2">
          <Label nativeID="year">{t('common.yearBuilt')}</Label>
          <Input
            aria-labelledby="year"
            keyboardType="number-pad"
            maxLength={4}
            placeholder={t('common.notSet')}
            value={form.yearBuilt}
            onChangeText={(yearBuilt) => update({ yearBuilt })}
          />
          {errors.yearBuilt && <Text className="text-sm text-destructive">{errors.yearBuilt}</Text>}
        </View>
        {AMENITIES.filter((a) => DETAIL_CODES.includes(a.code)).map(({ code }) => (
          <View key={code} role="radiogroup" aria-labelledby={`${code}-label`} className="gap-2">
            <Label nativeID={`${code}-label`}>{t(`amenity.${code}`)}</Label>
            <View className="flex-row gap-2">
              {CHOICES.map((choice) => {
                const selected = form.amenities[code] === choice.value;
                return (
                  <Pressable
                    key={choice.label}
                    role="radio"
                    aria-checked={selected}
                    aria-label={t('analyze.choice', { label: t(`amenity.${code}`), choice: choice.label })}
                    onPress={() => setAmenity(code, choice.value)}
                    className={cn(
                      'min-h-11 justify-center rounded-md border border-border bg-card px-3 py-2',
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
        <Label>{t('common.amenities')}</Label>
        {AMENITIES.filter((a) => !DETAIL_CODES.includes(a.code)).map(({ code }) => (
          <View key={code} className="min-h-11 flex-row items-center gap-3">
            <Checkbox
              aria-labelledby={code}
              checked={form.amenities[code] === true}
              onCheckedChange={(checked) => setAmenity(code, checked ? true : undefined)}
            />
            <Label nativeID={code} onPress={() => setAmenity(code, form.amenities[code] ? undefined : true)}>
              {t(`amenity.${code}`)}
            </Label>
          </View>
        ))}
      </View>

      {failed && (
        <View className="gap-2" role="alert">
          <Text className="text-sm text-destructive">
            {t('analyze.failed')}
          </Text>
          <Button variant="outline" onPress={submit} disabled={loading}>
            <Text>{t('common.retry')}</Text>
          </Button>
        </View>
      )}
      <Button onPress={submit} disabled={loading}>
        {loading ? <ActivityIndicator accessibilityLabel={t('common.analyzing')} /> : <Text>{t('analyze.submit')}</Text>}
      </Button>
      <Button
        variant="ghost"
        onPress={() => {
          setForm(EMPTY_FORM);
          setErrors({});
          setFormKey(formKey + 1);
        }}>
        <Text>{t('analyze.clear')}</Text>
      </Button>
    </ScrollView>
  );
}
