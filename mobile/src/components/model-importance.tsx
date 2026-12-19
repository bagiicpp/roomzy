import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { euros, t } from '@/lib/i18n';
import { getModel, type ModelInfo } from '@/lib/api';

// Same group names as the Analysis explanation (backend EXPLANATION_GROUPS).
const GROUPS: Record<string, string> = {
  squareMeters: t('group.size'),
  rooms: t('group.rooms'),
  floor: t('group.floor'),
  floorCount: t('group.floor'),
  buildYear: t('group.buildingAge'),
  hasBalcony: t('group.balconyAndLift'),
  hasElevator: t('group.balconyAndLift'),
  centreDistance: t('group.location'),
  collegeDistance: t('group.location'),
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
