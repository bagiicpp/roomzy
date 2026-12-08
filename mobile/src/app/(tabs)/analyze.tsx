import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export default function Analyze() {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background p-6">
      <Text className="font-display text-3xl">Analyze an apartment</Text>
      <Text variant="muted">Apartment entry comes with the API contract.</Text>
    </View>
  );
}
