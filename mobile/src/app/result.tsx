import { Redirect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { AnalysisView } from '@/components/analysis-view';
import { Dialog } from '@/components/dialog';
import { ResultScreen } from '@/components/result-screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { EMPTY_FORM, saveDraft } from '@/lib/apartment';
import { useI18n } from '@/lib/i18n';
import { usePaint } from '@/lib/paint';
import { getNewResult, type NewResult } from '@/lib/result';
import { saveApartment } from '@/lib/saved';

export default function Result() {
  const [result] = useState(getNewResult);
  // Nothing to show when the app was reloaded on this screen.
  return result ? <NewAnalysis result={result} /> : <Redirect href="/analyze" />;
}

function NewAnalysis({ result }: { result: NewResult }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const { t } = useI18n();
  const paint = usePaint(result.nextId);
  const [status, setStatus] = useState<'new' | 'saving' | 'saved'>('new');
  const [saveFailed, setSaveFailed] = useState(false);

  async function save() {
    if (status !== 'new') return;
    setStatus('saving');
    try {
      await saveApartment(db, result.apartment, result.locationLabel, result.analysis, result.preferencesRevision);
      setStatus('saved');
    } catch {
      setStatus('new');
      setSaveFailed(true);
    }
  }

  async function analyzeAnother() {
    await saveDraft(EMPTY_FORM);
    // A new value gives the form tab a fresh, empty form.
    router.dismissTo({ pathname: '/analyze', params: { fresh: String(Date.now()) } });
  }

  return (
    <ResultScreen
      label={result.locationLabel}
      paint={paint.own}
      suitability={result.analysis.suitability}
      footer={
        status === 'saved' ? (
          <View className="flex-row items-center gap-4" aria-live="polite">
            <View className="flex-row items-center gap-2">
              <Animated.View entering={ZoomIn.springify()}>
                <Icon as={Check} size={22} strokeWidth={3} className="text-success" />
              </Animated.View>
              <Text className="font-sans-semibold">{t('analyze.saved')}</Text>
            </View>
            <Button size="lg" className="flex-1" onPress={() => router.dismissTo('/saved')}>
              <Text>{t('analyze.openSaved')}</Text>
            </Button>
          </View>
        ) : (
          <Button size="lg" onPress={save} loading={status === 'saving'}>
            <Text>{t('analyze.save')}</Text>
          </Button>
        )
      }>
      <AnalysisView
        apartment={result.apartment}
        analysis={result.analysis}
        preferences={result.preferences}
        paint={paint}
        animate
      />
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={() => router.back()}>
          <Text>{t('analyze.edit')}</Text>
        </Button>
        <Button variant="outline" className="flex-1" onPress={analyzeAnother}>
          <Text>{t('analyze.another')}</Text>
        </Button>
      </View>
      <Dialog
        open={saveFailed}
        title={t('analyze.saveFailedTitle')}
        body={t('analyze.saveFailedBody')}
        onClose={() => setSaveFailed(false)}>
        <Button className="flex-1" onPress={() => setSaveFailed(false)}>
          <Text>{t('common.ok')}</Text>
        </Button>
      </Dialog>
    </ResultScreen>
  );
}
