import { Link } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function Saved() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text className="font-display text-3xl">Saved apartments</Text>
      <Text variant="muted">Apartments you analyze and save appear here.</Text>
      <Link href="/compare" asChild>
        <Button variant="outline">
          <Text>Compare</Text>
        </Button>
      </Link>
    </View>
  );
}
