import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, View } from 'react-native';

import { AnalysisView } from '@/components/analysis-view';
import { LocationPicker } from '@/components/location-picker';
import { ModelImportance } from '@/components/model-importance';
import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { Waiting } from '@/components/waiting';
import {
  EMPTY_FORM,
  loadDraft,
  saveDraft,
  validateApartment,
  type ApartmentErrors,
  type ApartmentForm,
} from '@/lib/apartment';
import { analyze, failureOf, type AnalyzeResponse, type Apartment, type Failure } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { AMENITIES, type AmenityCode, type Preferences } from '@/lib/preferences';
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

// Top to bottom, as on the form.
const ERROR_ORDER = ['location', 'askingRent', 'sizeM2', 'floor', 'yearBuilt'] as const;

export default function Analyze() {
  const db = useSQLiteContext();
  const [form, setForm] = useState<ApartmentForm | null>(null);
  const [errors, setErrors] = useState<ApartmentErrors>({});
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [shown, setShown] = useState<{
    apartment: Apartment;
    locationLabel: string;
    analysis: AnalyzeResponse;
    preferences: Preferences;
    preferencesRevision: number | null;
    saved: boolean;
  } | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<Partial<Record<keyof ApartmentErrors | 'details', number>>>({});

  // Android Back on a result returns to the form instead of leaving the tab.
  const showingResult = shown !== null;
  useFocusEffect(
    useCallback(() => {
      if (!showingResult) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setShown(null);
        return true;
      });
      return () => subscription.remove();
    }, [showingResult]),
  );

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
      const first = ERROR_ORDER.find((name) => result.errors[name])!;
      // floor and yearBuilt are measured inside the details section.
      const offset = first === 'floor' || first === 'yearBuilt' ? (tops.current.details ?? 0) : 0;
      scroll.current?.scrollTo({ y: Math.max(0, offset + (tops.current[first] ?? 0) - 16) });
      return;
    }
    setErrors({});
    setFailed(null);
    setLoading(true);
    try {
      const preferences = await getPreferences(db);
      const preferencesRevision = await getPreferencesRevision(db);
      const analysis = await analyze({ apartment: result.value, preferences });
      setShown({
        apartment: result.value,
        locationLabel: form!.location!.label,
        analysis,
        preferences,
        preferencesRevision,
        saved: false,
      });
      // Clear the stored draft but keep the form in state, so Edit still has the input.
      saveDraft(EMPTY_FORM);
    } catch (error) {
      setFailed(failureOf(error)); // the draft stays, so the student can retry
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
      // The keys keep the form and the result from sharing a scroll position.
      <ScrollView key="result" className="flex-1 bg-background" contentContainerClassName="gap-6 p-6">
        <View className="gap-1">
          <Text variant="h1" className="font-display text-3xl">
            {t('common.analysis')}
          </Text>
          <Text className="text-muted-foreground">{shown.locationLabel}</Text>
        </View>
        <AnalysisView apartment={shown.apartment} analysis={shown.analysis} preferences={shown.preferences} />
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
      key="form"
      ref={scroll}
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 p-6"
      keyboardShouldPersistTaps="handled">
      <Text variant="h1" className="font-display text-3xl">
        {t('common.analyzeApartment')}
      </Text>

      <View onLayout={(e) => (tops.current.location = e.nativeEvent.layout.y)}>
        <LocationPicker
          key={formKey}
          value={form.location}
          onChange={(location) => update({ location })}
          error={errors.location}
        />
      </View>

      <View className="gap-2" onLayout={(e) => (tops.current.askingRent = e.nativeEvent.layout.y)}>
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

      <View className="gap-2" onLayout={(e) => (tops.current.sizeM2 = e.nativeEvent.layout.y)}>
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

      <View className="gap-4" onLayout={(e) => (tops.current.details = e.nativeEvent.layout.y)}>
        <View className="gap-1">
          <Text variant="h3">{t('analyze.moreDetails')}</Text>
          <Text variant="muted">{t('analyze.moreDetailsHint')}</Text>
        </View>
        <View className="gap-2" onLayout={(e) => (tops.current.floor = e.nativeEvent.layout.y)}>
          <Stepper
            label={t('common.floor')}
            value={form.floor}
            min={0}
            max={50}
            optional
            onChange={(floor) => update({ floor })}
          />
          {errors.floor && <Text className="text-sm text-destructive">{errors.floor}</Text>}
        </View>
        <Stepper
          label={t('common.buildingFloors')}
          value={form.buildingFloors}
          min={1}
          max={50}
          optional
          onChange={(buildingFloors) => update({ buildingFloors })}
        />
        <View className="gap-2" onLayout={(e) => (tops.current.yearBuilt = e.nativeEvent.layout.y)}>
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
            {t(`analyze.failed.${failed}`)}
          </Text>
          <Button variant="outline" onPress={submit} disabled={loading}>
            <Text>{t('common.retry')}</Text>
          </Button>
        </View>
      )}
      <Button onPress={submit} disabled={loading}>
        <Text>{t('analyze.submit')}</Text>
      </Button>
      {loading && <Waiting label={t('common.analyzing')} />}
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
