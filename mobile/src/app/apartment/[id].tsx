import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export default function Apartment() {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-display text-3xl">Apartment</Text>
      <Text variant="muted">Saved apartment details come later.</Text>
    </View>
  );
}
