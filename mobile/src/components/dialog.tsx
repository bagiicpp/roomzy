import { Modal, Pressable, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { MOVE } from '@/lib/motion';

/** A question or message over the screen. Android Back and tapping outside call onClose. */
export function Dialog({
  open,
  title,
  body,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  body: string;
  onClose: () => void;
  /** The buttons. */
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion(); // Modal's own fade does not check it
  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose}>
      <View className="flex-1 justify-center p-6">
        {/* The dialog has its own cancel button for screen readers. */}
        <Pressable accessible={false} className="absolute inset-0 bg-black/60" onPress={onClose} />
        <Animated.View entering={FadeInDown.springify(MOVE.duration).dampingRatio(MOVE.dampingRatio)}>
          <View accessibilityViewIsModal className="gap-5 rounded-[28px] bg-card p-5">
            <View className="gap-2">
              <Text variant="h3">{title}</Text>
              <Text className="leading-6 text-muted-foreground">{body}</Text>
            </View>
            <View className="flex-row gap-3">{children}</View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
