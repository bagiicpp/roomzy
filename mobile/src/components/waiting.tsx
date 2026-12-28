import { useEffect, useState } from 'react';

import { Text } from '@/components/ui/text';
import { useI18n } from '@/lib/i18n';

const SLOW_MS = 4000;

/** Shown while a request runs: says so when it takes long, since a sleeping server needs about a minute. */
export function SlowNotice() {
  const { t } = useI18n();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return slow ? (
    <Text variant="muted" aria-live="polite">
      {t('common.waking')}
    </Text>
  ) : null;
}
