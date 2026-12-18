import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { AnalysisView } from '@/components/analysis-view';
import { ModelImportance } from '@/components/model-importance';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Waiting } from '@/components/waiting';
import { analyze, failureOf, type Failure } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { t } from '@/lib/i18n';
import type { Preferences } from '@/lib/preferences';
import { deleteApartment, loadSaved, replaceAnalysis, type SavedApartment } from '@/lib/saved';
import { cn } from '@/lib/utils';

export default function Apartment() {
  const db = useSQLiteContext();
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [saved, setSaved] = useState<SavedApartment | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);

  // Reload on focus: preferences may have changed since this screen was last shown.
  useFocusEffect(
    useCallback(() => {
      Promise.all([loadSaved(db, id), getPreferences(db)]).then(([s, p]) => {
        setSaved(s);
        setPreferences(p);
      });
    }, [db, id]),
  );

  if (!saved) return null;

  async function reanalyze() {
    if (loading) return;
    setFailed(null);
    setLoading(true);
    try {
      const preferences = await getPreferences(db);
      const preferencesRevision = await getPreferencesRevision(db);
      const analysis = await analyze({ apartment: saved!.apartment, preferences });
      await replaceAnalysis(db, id, analysis, preferencesRevision); // the stored Analysis stays if analyze failed
      setSaved(await loadSaved(db, id));
    } catch (error) {
      setFailed(failureOf(error));
    } finally {
      setLoading(false);
    }
  }

  function confirmDelete() {
    Alert.alert(t('apartment.deleteTitle'), t('apartment.deleteBody'), [
      { text: t('apartment.cancel'), style: 'cancel' },
      {
        text: t('apartment.delete'),
        style: 'destructive',
        onPress: async () => {
          await deleteApartment(db, id);
          router.back();
        },
      },
    ]);
  }

  const { location, estimateUnavailableReason } = saved.analysis;
  const incomplete =
    location.travelTimesUnavailableReason === 'provider_unavailable' ||
    location.nearbyServicesUnavailableReason === 'provider_unavailable' ||
    estimateUnavailableReason === 'model_unavailable';
  const reanalyzeControls = (
    <>
      {failed && (
        <Text className="text-sm text-destructive" role="alert">
          {t(`apartment.reanalyzeFailed.${failed}`)}
        </Text>
      )}
      <Button variant={saved.outdated || incomplete ? 'default' : 'outline'} onPress={reanalyze} disabled={loading}>
        <Text>{t('apartment.reanalyze')}</Text>
      </Button>
      {loading && <Waiting label={t('common.analyzing')} />}
    </>
  );

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-6 p-6">
      <Text variant="h1" className="font-display text-3xl">
        {saved.locationLabel}
      </Text>
      {(saved.outdated || incomplete) && (
        <View className={cn('gap-3 rounded-xl border p-4', saved.outdated ? 'border-destructive' : 'border-border')}>
          {saved.outdated && <Text className="text-destructive">{t('common.outdated')}</Text>}
          {incomplete && <Text>{t('apartment.incomplete')}</Text>}
          {reanalyzeControls}
        </View>
      )}
      {/* An outdated Analysis was made with other preferences, which are not stored. */}
      <AnalysisView
        apartment={saved.apartment}
        analysis={saved.analysis}
        preferences={saved.outdated ? null : preferences}
      />
      {saved.analysis.explanation && <ModelImportance />}
      {!saved.outdated && !incomplete && reanalyzeControls}
      <Button variant="outline" onPress={confirmDelete}>
        <Text>{t('apartment.delete')}</Text>
      </Button>
    </ScrollView>
  );
}
