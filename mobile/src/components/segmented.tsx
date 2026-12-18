import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { MOVE } from '@/lib/motion';
import { cn } from '@/lib/utils';

const INSET = 4;

/** A short list of options in one row; the highlight slides to the chosen one. */
export function Segmented<T>({
  label,
  options,
  value,
  onChange,
}: {
  /** For screen readers. */
  label: string;
  options: readonly { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const index = options.findIndex((o) => o.value === value);
  const position = useSharedValue(index);
  useEffect(() => {
    position.set(withSpring(index, MOVE));
  }, [position, index]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: `${position.get() * 100}%` }] }));
  return (
    <View
      role="radiogroup"
      aria-label={label}
      className="flex-row rounded-md bg-accent"
      style={{ padding: INSET }}>
      {/* Sized in percent, not measured, so it is in place from the first frame. */}
      <View style={{ position: 'absolute', top: INSET, bottom: INSET, left: INSET, right: INSET }}>
        <Animated.View style={[{ height: '100%', width: `${100 / options.length}%` }, thumb]}>
          <View className="flex-1 rounded-[10px] bg-primary" />
        </Animated.View>
      </View>
      {options.map((o, i) => (
        <Pressable
          key={o.label}
          role="radio"
          aria-checked={i === index}
          aria-label={`${label}: ${o.label}`}
          onPress={() => {
            // Starts before React renders what the choice changes.
            position.set(withSpring(i, MOVE));
            onChange(o.value);
          }}
          className="min-h-12 flex-1 items-center justify-center px-1">
          <Text className={cn('text-center font-sans-semibold leading-5', i === index && 'text-primary-foreground')}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
