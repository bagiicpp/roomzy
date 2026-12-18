import { Pressable, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { PRESS } from '@/lib/motion';

/** A Pressable whose content gives way under the finger. className is for layout; the look goes on the content. */
export function PressScale({
  children,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, 'children'> & { className?: string; children: React.ReactNode }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Pressable
      onPressIn={(e) => {
        scale.set(withSpring(0.96, PRESS));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, PRESS));
        onPressOut?.(e);
      }}
      {...props}>
      <Animated.View style={style}>{children}</Animated.View>
    </Pressable>
  );
}
