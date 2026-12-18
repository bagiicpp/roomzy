import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import type { ComponentUnavailableReason, ScoreComponent, ScoreComponentName } from '@/lib/api';
import { decimal, t } from '@/lib/i18n';
import { LAND } from '@/lib/motion';
import type { Paint } from '@/lib/paint';

const LABELS: Record<ScoreComponentName, string> = {
  affordability: t('component.affordability'),
  size: t('component.size'),
  location: t('component.location'),
  amenities: t('component.amenities'),
};
const UNAVAILABLE: Record<ComponentUnavailableReason, string> = {
  preference_not_set: t('unavailable.preference_not_set'),
  data_unavailable: t('unavailable.data_unavailable'),
};

const HEIGHT = 148;
/** Room for the number at the top of the paint; a lower board shows it above the paint instead. */
const NUMBER_HEIGHT = 44;
/** Paint below the edge, so the spring's overshoot leaves no gap. */
const SPARE = 24;

function Fill({ value, paint, delay, animate }: { value: number; paint: Paint; delay: number; animate: boolean }) {
  const height = (value / 10) * HEIGHT;
  const inside = height >= NUMBER_HEIGHT;
  // Starts low but with its number already showing.
  const drop = useSharedValue(animate ? Math.max(0, height - NUMBER_HEIGHT) : 0);
  useEffect(() => {
    drop.set(withDelay(delay, withSpring(0, LAND)));
  }, [drop, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: drop.get() }] }));
  const number = (
    <Text
      className="px-3 pt-2.5 font-display text-xl"
      style={inside ? { color: paint.on } : undefined}
      maxFontSizeMultiplier={1.3}>
      {decimal(value, 1)}
    </Text>
  );
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: -SPARE }, style]}>
      {!inside && number}
      <View style={{ height: height + SPARE, borderRadius: 14, backgroundColor: paint.color }}>{inside && number}</View>
    </Animated.View>
  );
}

/** The score components as painted boards, each filled to its value. */
export function ScoreBoards({
  components,
  paints,
  animate,
}: {
  components: ScoreComponent[];
  paints: Paint[];
  animate: boolean;
}) {
  // Long Slovenian labels need half the width at large text sizes.
  const twoColumns = useWindowDimensions().fontScale > 1.15;
  return (
    <View className="flex-row flex-wrap gap-y-3" style={{ margin: -4 }}>
      {components.map((c, i) => {
        const weight = t('view.weight', { n: Math.round(c.weight * 100) });
        const reason = UNAVAILABLE[c.unavailableReason ?? 'data_unavailable'];
        return (
          <View
            key={c.name}
            accessible
            aria-label={`${LABELS[c.name]}: ${c.value == null ? reason : `${t('common.outOf10', { value: decimal(c.value, 1) })}, ${weight}`}`}
            style={{ width: twoColumns ? '50%' : '25%', padding: 4 }}>
            {c.value == null ? (
              // Dashed and empty: unknown, not zero.
              <View
                className="items-center justify-center rounded-md border border-dashed border-input p-1.5"
                style={{ height: HEIGHT }}>
                <Text className="text-center text-xs text-muted-foreground">{reason}</Text>
              </View>
            ) : (
              <View className="overflow-hidden rounded-md bg-secondary" style={{ height: HEIGHT }}>
                <Fill value={c.value} paint={paints[i % paints.length]} delay={i * 60} animate={animate} />
              </View>
            )}
            <Text className="mt-1.5 text-sm font-sans-semibold leading-4">{LABELS[c.name]}</Text>
            {c.value != null && <Text className="text-xs text-muted-foreground">{weight}</Text>}
          </View>
        );
      })}
    </View>
  );
}
