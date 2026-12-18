import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Hive } from '@/components/hive';
import { Text } from '@/components/ui/text';
import { t } from '@/lib/i18n';

const SLOW_MS = 4000;

/** Progress line for a request; a sleeping server takes about a minute, so it says so. */
export function Waiting({ label, size = 24 }: { label: string; size?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View className="flex-row items-center gap-4" aria-live="polite">
      <Hive height={size} moving />
      <Text className="flex-1 font-sans-medium leading-5">
        {slow ? t('common.waking') : label}
      </Text>
    </View>
  );
}
