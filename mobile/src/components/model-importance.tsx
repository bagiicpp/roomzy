import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { getModel, type ModelInfo } from '@/lib/api';

// Same group names as the Analysis explanation (backend EXPLANATION_GROUPS).
const GROUPS: Record<string, string> = {
  squareMeters: 'Size',
  rooms: 'Rooms',
  floor: 'Floor',
  floorCount: 'Floor',
  buildYear: 'Building age',
  hasBalcony: 'Balcony and lift',
  hasElevator: 'Balcony and lift',
  centreDistance: 'Location',
  collegeDistance: 'Location',
};

/** Model-wide importance from GET /model; renders nothing while loading, offline or on failure. */
export function ModelImportance() {
  const [model, setModel] = useState<ModelInfo | null>(null);
  useEffect(() => {
    getModel().then(setModel, () => {});
  }, []);
  if (!model) return null;

  const shares = new Map<string, number>();
  for (const { feature, importance } of model.featureImportance) {
    const group = GROUPS[feature] ?? feature;
    shares.set(group, (shares.get(group) ?? 0) + importance);
  }
  const top = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <View className="gap-2 rounded-xl border border-border bg-card p-4">
      <Text variant="h4">Across all apartments</Text>
      <Text variant="muted">
        Model-wide, not about this apartment: the estimate relies most on{' '}
        {top.map(([name, share]) => `${name} (${Math.round(share * 100)}%)`).join(', ')}.
      </Text>
      <Text variant="muted">
        Typical error: ±€{Math.round(model.validationMaeCents / 100)} / month
      </Text>
    </View>
  );
}
