import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { t } from '@/lib/i18n';

const SLOW_MS = 4000;

/** Progress line for a request; a sleeping server takes about a minute, so it says so. */
export function Waiting({ label }: { label: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View className="flex-row items-center gap-2" aria-live="polite">
      <ActivityIndicator size="small" />
      <Text variant="muted" className="flex-1">
        {slow ? t('common.waking') : label}
      </Text>
    </View>
  );
}
