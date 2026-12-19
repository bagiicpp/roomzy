import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { PressScale } from '@/components/press-scale';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { LAND } from '@/lib/motion';
import { cn } from '@/lib/utils';

/** One option that can be on or off; the fill and the tick spring in. */
export function Choice({
  label,
  selected,
  role,
  onPress,
  className,
}: {
  label: string;
  selected: boolean;
  role: 'checkbox' | 'radio';
  onPress: () => void;
  className?: string;
}) {
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(withSpring(selected ? 1 : 0, LAND));
  }, [on, selected]);
  const fill = useAnimatedStyle(() => ({
    opacity: Math.min(1, on.get() * 2),
    transform: [{ scale: 0.9 + 0.1 * on.get() }],
  }));
  const tick = useAnimatedStyle(() => ({ transform: [{ scale: on.get() }] }));
  return (
    <PressScale role={role} aria-checked={selected} aria-label={label} onPress={onPress} className={className}>
      <View className="min-h-12 flex-row items-center gap-3 rounded-md border border-input px-4 py-2">
        <Animated.View style={[{ position: 'absolute', top: -1, right: -1, bottom: -1, left: -1 }, fill]}>
          <View className="flex-1 rounded-md bg-primary" />
        </Animated.View>
        <Text className={cn('flex-1 font-sans-medium leading-5', selected && 'text-primary-foreground')}>{label}</Text>
        <Animated.View style={tick}>
          <Icon as={Check} size={18} strokeWidth={3} className="text-primary-foreground" />
        </Animated.View>
      </View>
    </PressScale>
  );
}
