import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { listSaved } from '@/lib/saved';

export default function Compare() {
  const db = useSQLiteContext();
  const [count, setCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved(db).then((items) => setCount(items.length));
    }, [db]),
  );

  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-display text-3xl" role="heading">
        Compare apartments
      </Text>
      {count !== null && count < 2 ? (
        <>
          <Text variant="muted" className="text-center">
            Save at least two apartments to compare them. You have {count} saved.
          </Text>
          <Link href="/analyze" asChild>
            <Button>
              <Text>Analyze an apartment</Text>
            </Button>
          </Link>
        </>
      ) : (
        <Text variant="muted">Pick two saved apartments to compare.</Text>
      )}
    </View>
  );
}
