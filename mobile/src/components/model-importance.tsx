import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useI18n, type Key } from '@/lib/i18n';
import { getModel, type ModelInfo } from '@/lib/api';

// Same group names as the Analysis explanation (backend EXPLANATION_GROUPS).
const GROUPS: Record<string, Key> = {
  squareMeters: 'group.size',
  rooms: 'group.rooms',
  floor: 'group.floor',
  floorCount: 'group.floor',
  buildYear: 'group.buildingAge',
  hasBalcony: 'group.balconyAndLift',
  hasElevator: 'group.balconyAndLift',
  centreDistance: 'group.location',
  collegeDistance: 'group.location',
};

/** Model-wide importance from GET /model; renders nothing while loading, offline or on failure. */
export function ModelImportance() {
  const { t, euros } = useI18n();
  const [model, setModel] = useState<ModelInfo | null>(null);
  useEffect(() => {
    getModel().then(setModel, () => {});
  }, []);
  if (!model) return null;

  const shares = new Map<string, number>();
  for (const { feature, importance } of model.featureImportance) {
    const group = GROUPS[feature] ? t(GROUPS[feature]) : feature;
    shares.set(group, (shares.get(group) ?? 0) + importance);
  }
  const top = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <View className="gap-1 border-t border-border pt-3">
      <Text className="font-sans-semibold" role="heading">{t('importance.title')}</Text>
      <Text variant="muted">
        {t('importance.body', {
          list: top.map(([name, share]) => `${name} (${Math.round(share * 100)}%)`).join(', '),
        })}
      </Text>
      <Text variant="muted">
        {t('importance.error', { value: euros(model.validationMaeCents) })}
      </Text>
    </View>
  );
}
