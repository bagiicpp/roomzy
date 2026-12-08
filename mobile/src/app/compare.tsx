import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export default function Compare() {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-display text-3xl">Compare apartments</Text>
      <Text variant="muted">Pick two saved apartments to compare.</Text>
    </View>
  );
}
