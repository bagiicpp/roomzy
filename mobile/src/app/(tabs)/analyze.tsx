import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Image as ImageIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';

import { Choice } from '@/components/choice';
import { LocationPicker } from '@/components/location-picker';
import { FromPicture, PictureFill } from '@/components/picture-fill';
import { Footer, Group, Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Stepper } from '@/components/stepper';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { SlowNotice } from '@/components/waiting';
import {
  BUILDING_FLOORS,
  editForm,
  EMPTY_FORM,
  FLOOR,
  loadDraft,
  mergePicture,
  ROOMS,
  saveDraft,
  validateApartment,
  type ApartmentErrors,
  type ApartmentForm,
  type PictureField,
} from '@/lib/apartment';
import { analyze, failureOf, type Failure, type ListingPictureValues } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { AMENITIES, type AmenityCode } from '@/lib/preferences';
import { useI18n } from '@/lib/i18n';
import { setNewResult } from '@/lib/result';
import { nextApartmentId } from '@/lib/saved';

// balcony and lift are model inputs: asked with "not sure", under "more details".
const DETAIL_CODES: AmenityCode[] = ['balcony', 'lift'];
// Top to bottom, as on the form.
const ERROR_ORDER = ['location', 'askingRent', 'sizeM2', 'floor', 'yearBuilt'] as const;

export default function Analyze() {
  // "Analyze another" on a result passes a new value, which starts the form over.
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  return <AnalyzeForm key={fresh} />;
}

function AnalyzeForm() {
  const db = useSQLiteContext();
  const { t, decimal } = useI18n();
  const [form, setForm] = useState<ApartmentForm | null>(null);
  const [errors, setErrors] = useState<ApartmentErrors>({});
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  // Always the newest form, also for a picture answer that arrives seconds after it was asked for.
  const latest = useRef<ApartmentForm>(EMPTY_FORM);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<Partial<Record<keyof ApartmentErrors | 'basics' | 'details', number>>>({});

  function change(next: (current: ApartmentForm) => ApartmentForm) {
    latest.current = next(latest.current);
    setForm(latest.current);
  }

  useEffect(() => {
    loadDraft().then((draft) => {
      latest.current = draft;
      setForm(draft);
    });
  }, []);

  // Autosave every change, so a failed analysis or an app restart loses nothing.
  useEffect(() => {
    if (form) saveDraft(form);
  }, [form]);

  if (!form) return null;

  const choices = [
    { label: t('common.yes'), value: true },
    { label: t('common.no'), value: false },
    { label: t('common.notSure'), value: undefined },
  ] as const;

  const update = (patch: Partial<ApartmentForm>) => change((current) => editForm(current, patch));
  const setAmenity = (code: AmenityCode, value: boolean | undefined) => {
    const { [code]: _old, ...rest } = form.amenities;
    update({ amenities: value === undefined ? rest : { ...rest, [code]: value } });
  };
  const mark = (field: PictureField) => form.fromPicture.includes(field) && <FromPicture />;
  // An unticked box looks the same for "no" and "not sure", so the mark says which was read.
  const amenityMark = (code: AmenityCode) =>
    form.fromPicture.includes(code) && <FromPicture no={form.amenities[code] === false} />;

  function fill(read: ListingPictureValues) {
    let count = 0;
    change((current) => {
      const merged = mergePicture(current, read, decimal);
      count = merged.filled.length;
      return merged.form;
    });
    return count;
  }

  async function submit() {
    if (loading) return;
    const result = validateApartment(form!);
    if (!result.ok) {
      setErrors(result.errors);
      const first = ERROR_ORDER.find((name) => result.errors[name])!;
      // These fields are measured inside their group.
      const group = first === 'location' ? null : first === 'askingRent' || first === 'sizeM2' ? 'basics' : 'details';
      const offset = group ? (tops.current[group] ?? 0) : 0;
      scroll.current?.scrollTo({ y: Math.max(0, offset + (tops.current[first] ?? 0) - 16) });
      return;
    }
    setErrors({});
    setFailed(null);
    setLoading(true);
    try {
      const preferences = getPreferences(db);
      const preferencesRevision = await getPreferencesRevision(db);
      const analysis = await analyze({ apartment: result.value, preferences });
      setNewResult({
        nextId: await nextApartmentId(db),
        apartment: result.value,
        locationLabel: form!.location!.label,
        analysis,
        preferences,
        preferencesRevision,
      });
      router.push('/result');
      // A picture still being read is dropped: this apartment is already analyzed.
      setFormKey((key) => key + 1);
      // Clear the stored draft but keep the form in state, so going back still has the input.
      saveDraft(EMPTY_FORM);
    } catch (error) {
      setFailed(failureOf(error)); // the draft stays, so the student can retry
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-4 px-4 pb-8 pt-4"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled">
        <Text variant="h1" className="px-1 pb-1">
          {t('common.analyzeApartment')}
        </Text>

        <PictureFill key={formKey} onRead={fill} />

        <View onLayout={(e) => (tops.current.location = e.nativeEvent.layout.y)}>
          <Group>
            <LocationPicker
              key={formKey}
              query={form.addressSearch}
              onQueryChange={(addressSearch) => update({ addressSearch })}
              note={mark('address')}
              value={form.location}
              onChange={(location) => update({ location })}
              error={errors.location && t(...errors.location)}
            />
          </Group>
        </View>

        <View onLayout={(e) => (tops.current.basics = e.nativeEvent.layout.y)}>
          <Group>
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
              {mark('askingRent')}
              {form.fromPicture.includes('askingRent') && (
                <Text className="text-sm font-sans-semibold">
                  {t(form.utilitiesIncluded ? 'picture.utilitiesIncluded' : 'picture.checkUtilities')}
                </Text>
              )}
              {errors.askingRent && <Text className="text-sm text-destructive">{t(...errors.askingRent)}</Text>}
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
              {mark('sizeM2')}
              {errors.sizeM2 && <Text className="text-sm text-destructive">{t(...errors.sizeM2)}</Text>}
            </View>
            <View className="gap-2">
              <Stepper
                label={t('common.rooms')}
                value={form.rooms}
                {...ROOMS}
                onChange={(rooms) => update({ rooms: rooms! })}
              />
              {mark('rooms')}
            </View>
          </Group>
        </View>

        <View onLayout={(e) => (tops.current.details = e.nativeEvent.layout.y)}>
          <Group>
            <View className="gap-1">
              <Text variant="h4">{t('analyze.moreDetails')}</Text>
              <Text variant="muted">{t('analyze.moreDetailsHint')}</Text>
            </View>
            <View className="gap-2" onLayout={(e) => (tops.current.floor = e.nativeEvent.layout.y)}>
              <Stepper
                label={t('common.floor')}
                value={form.floor}
                {...FLOOR}
                optional
                onChange={(floor) => update({ floor })}
              />
              {mark('floor')}
              {errors.floor && <Text className="text-sm text-destructive">{t(...errors.floor)}</Text>}
            </View>
            <View className="gap-2">
              <Stepper
                label={t('common.buildingFloors')}
                value={form.buildingFloors}
                {...BUILDING_FLOORS}
                optional
                onChange={(buildingFloors) => update({ buildingFloors })}
              />
              {mark('buildingFloors')}
            </View>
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
              {mark('yearBuilt')}
              {errors.yearBuilt && <Text className="text-sm text-destructive">{t(...errors.yearBuilt)}</Text>}
            </View>
            {AMENITIES.filter((a) => DETAIL_CODES.includes(a.code)).map(({ code }) => (
              <View key={code} className="gap-2">
                <Label>{t(`amenity.${code}`)}</Label>
                <Segmented
                  label={t(`amenity.${code}`)}
                  options={choices}
                  value={form.amenities[code]}
                  onChange={(value) => setAmenity(code, value)}
                />
                {mark(code)}
              </View>
            ))}
          </Group>
        </View>

        <Group>
          <View className="gap-2">
            <Label>{t('common.amenities')}</Label>
            {AMENITIES.filter((a) => !DETAIL_CODES.includes(a.code)).map(({ code }) => (
              <View key={code} className="gap-2">
                <Choice
                  role="checkbox"
                  label={t(`amenity.${code}`)}
                  selected={form.amenities[code] === true}
                  onPress={() => setAmenity(code, form.amenities[code] ? undefined : true)}
                />
                {amenityMark(code)}
              </View>
            ))}
          </View>
        </Group>

        <Button
          variant="ghost"
          onPress={() => {
            change(() => EMPTY_FORM);
            setErrors({});
            setFormKey(formKey + 1);
          }}>
          <Text>{t('analyze.clear')}</Text>
        </Button>
      </ScrollView>
      <Footer>
        {form.fromPicture.length > 0 && (
          <View className="flex-row items-center gap-2">
            <Icon as={ImageIcon} size={18} />
            <Text className="flex-1 text-sm font-sans-semibold">{t('picture.check')}</Text>
          </View>
        )}
        {loading && <SlowNotice />}
        {failed && (
          <Text className="text-sm text-destructive" role="alert">
            {t(`analyze.failed.${failed}`)}
          </Text>
        )}
        <Button size="lg" onPress={submit} loading={loading}>
          <Text>{t(failed ? 'common.retry' : 'analyze.submit')}</Text>
        </Button>
      </Footer>
    </Screen>
  );
}
