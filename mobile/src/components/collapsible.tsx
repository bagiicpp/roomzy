import { ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { MOVE } from '@/lib/motion';

/** A titled row that unfolds its content. */
export function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);
  const height = useSharedValue(0);
  const body = useAnimatedStyle(() => ({ height: height.get() * progress.get(), opacity: progress.get() }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.get() * 180}deg` }] }));

  function toggle() {
    progress.set(withSpring(open ? 0 : 1, MOVE));
    setOpen(!open);
  }

  return (
    <View>
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={toggle}
        className="min-h-14 flex-row items-center justify-between gap-3 px-1 active:opacity-60">
        <Text className="flex-1 text-lg font-sans-semibold leading-6">{title}</Text>
        <Animated.View style={arrow}>
          <Icon as={ChevronDown} size={22} />
        </Animated.View>
      </Pressable>
      <Animated.View style={[{ overflow: 'hidden' }, body]} aria-hidden={!open} pointerEvents={open ? 'auto' : 'none'}>
        {/* Absolute, so it keeps its full height while the wrapper unfolds. */}
        <View
          className="gap-3 px-1 pb-5"
          style={{ position: 'absolute', left: 0, right: 0 }}
          onLayout={(e) => height.set(e.nativeEvent.layout.height)}>
          {children}
        </View>
      </Animated.View>
    </View>
  );
}
