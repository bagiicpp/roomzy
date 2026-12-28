import { Link } from 'expo-router';
import { View } from 'react-native';

import { Hive } from '@/components/hive';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/lib/i18n';

/** Nothing here yet, and the way to change that. */
export function EmptyState({ title, body }: { title?: string; body: string }) {
  const { t } = useI18n();
  return (
    <View className="gap-5 rounded-[28px] bg-card p-5">
      <Hive height={96} />
      <View className="gap-1">
        {title && <Text variant="h3">{title}</Text>}
        <Text className="leading-6 text-muted-foreground">{body}</Text>
      </View>
      <Link href="/analyze" asChild>
        <Button size="lg">
          <Text>{t('common.analyzeApartment')}</Text>
        </Button>
      </Link>
    </View>
  );
}
