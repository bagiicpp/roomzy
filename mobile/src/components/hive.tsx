import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { usePaints } from '@/lib/paint';

const LEVELS = [0.55, 0.85, 0.4, 1, 0.7];

function Bar({ color, level, height, delay, moving }: { color: string; level: number; height: number; delay: number; moving: boolean }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!moving) return;
    const wave = withTiming(0.35, { duration: 520, easing: Easing.inOut(Easing.quad) });
    scale.set(withDelay(delay, withRepeat(wave, -1, true)));
  }, [scale, delay, moving]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.get() }] }));
  return (
    <Animated.View
      style={[
        {
          width: height * 0.36,
          height: height * level,
          borderRadius: height * 0.09,
          backgroundColor: color,
          transformOrigin: 'bottom',
        },
        style,
      ]}
    />
  );
}

/** The row of painted boards: still on empty screens, moving while something loads. */
export function Hive({ height, moving = false }: { height: number; moving?: boolean }) {
  const paints = usePaints();
  return (
    <View aria-hidden style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: height * 0.08 }}>
      {LEVELS.map((level, i) => (
        <Bar key={i} color={paints[i].color} level={level} height={height} delay={i * 110} moving={moving} />
      ))}
    </View>
  );
}
