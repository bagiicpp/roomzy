import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AnalysisView } from '@/components/analysis-view';
import { Dialog } from '@/components/dialog';
import { ResultScreen } from '@/components/result-screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { SlowNotice } from '@/components/waiting';
import { analyze, failureOf, type Failure } from '@/lib/api';
import { getPreferences, getPreferencesRevision } from '@/lib/database';
import { useI18n } from '@/lib/i18n';
import { usePaint } from '@/lib/paint';
import type { Preferences } from '@/lib/preferences';
import { getOrigin } from '@/lib/result';
import { deleteApartment, loadSaved, replaceAnalysis, type SavedApartment } from '@/lib/saved';
import { cn } from '@/lib/utils';

export default function Apartment() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { t } = useI18n();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const paint = usePaint(id);
  const [saved, setSaved] = useState<SavedApartment | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Reload on focus: preferences may have changed since this screen was last shown.
  useFocusEffect(
    useCallback(() => {
      loadSaved(db, id).then((s) => {
        setSaved(s);
        setPreferences(getPreferences(db));
      });
    }, [db, id]),
  );

  const origin = getOrigin(id);
  if (!saved) {
    // The tapped card stays in place until its Analysis is read, then grows.
    return (
      <View className="flex-1 bg-background">
        {origin && (
          <View
            style={{
              position: 'absolute',
              left: origin.x,
              top: origin.y,
              width: origin.width,
              height: origin.height,
              borderRadius: 20,
              backgroundColor: paint.own.color,
            }}
          />
        )}
      </View>
    );
  }

  async function reanalyze() {
    if (loading) return;
    setFailed(null);
    setLoading(true);
    try {
      const preferences = getPreferences(db);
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

  async function remove() {
    setDeleting(true);
    try {
      await deleteApartment(db, id);
      setConfirming(false);
      router.back();
    } finally {
      setDeleting(false);
    }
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
      <Button variant={saved.outdated || incomplete ? 'default' : 'outline'} onPress={reanalyze} loading={loading}>
        <Text>{t('apartment.reanalyze')}</Text>
      </Button>
      {loading && <SlowNotice />}
    </>
  );

  return (
    <ResultScreen
      label={saved.locationLabel}
      paint={paint.own}
      suitability={saved.analysis.suitability}
      origin={origin}>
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
        paint={paint}
        animate={false}
      />
      {!saved.outdated && !incomplete && reanalyzeControls}
      <Button variant="outline" onPress={() => setConfirming(true)}>
        <Text>{t('apartment.delete')}</Text>
      </Button>
      <Dialog
        open={confirming}
        title={t('apartment.deleteTitle')}
        body={t('apartment.deleteBody', { label: saved.locationLabel })}
        onClose={() => !deleting && setConfirming(false)}>
        <Button variant="outline" className="flex-1" disabled={deleting} onPress={() => setConfirming(false)}>
          <Text>{t('common.cancel')}</Text>
        </Button>
        <Button variant="destructive" className="flex-1" loading={deleting} onPress={remove}>
          <Icon as={Trash2} size={18} />
          <Text>{t('apartment.delete')}</Text>
        </Button>
      </Dialog>
    </ResultScreen>
  );
}
