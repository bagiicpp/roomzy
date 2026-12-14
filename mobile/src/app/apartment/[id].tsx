import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';

import { AnalysisView } from '@/components/analysis-view';
import { ModelImportance } from '@/components/model-importance';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { analyze } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { t } from '@/lib/i18n';
import { deleteApartment, loadSaved, replaceAnalysis, type SavedApartment } from '@/lib/saved';

export default function Apartment() {
  const db = useSQLiteContext();
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [saved, setSaved] = useState<SavedApartment | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // Reload on focus: preferences may have changed since this screen was last shown.
  useFocusEffect(
    useCallback(() => {
      loadSaved(db, id).then(setSaved);
    }, [db, id]),
  );

  if (!saved) return null;

  async function reanalyze() {
    if (loading) return;
    setFailed(false);
    setLoading(true);
    try {
      const preferences = await getPreferences(db);
      const preferencesRevision = await getPreferencesRevision(db);
      const analysis = await analyze({ apartment: saved!.apartment, preferences });
      await replaceAnalysis(db, id, analysis, preferencesRevision); // the stored Analysis stays if analyze failed
      setSaved(await loadSaved(db, id));
    } catch {
      setFailed(true);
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

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-6 p-6">
      <Text variant="h1" className="font-display text-3xl">
        {saved.locationLabel}
      </Text>
      {saved.outdated && (
        <View className="gap-3 rounded-xl border border-destructive p-4">
          <Text className="text-destructive">{t('common.outdated')}</Text>
          {failed && (
            <Text className="text-sm text-destructive" role="alert">
              {t('apartment.reanalyzeFailed')}
            </Text>
          )}
          <Button onPress={reanalyze} disabled={loading}>
            {loading ? <ActivityIndicator accessibilityLabel={t('common.analyzing')} /> : <Text>{t('apartment.reanalyze')}</Text>}
          </Button>
        </View>
      )}
      <AnalysisView apartment={saved.apartment} analysis={saved.analysis} />
      {saved.analysis.explanation && <ModelImportance />}
      <Button variant="outline" onPress={confirmDelete}>
        <Text>{t('apartment.delete')}</Text>
      </Button>
    </ScrollView>
  );
}
