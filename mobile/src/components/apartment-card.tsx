import { useRouter } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { decimal, euros, t } from '@/lib/i18n';
import { PRESS } from '@/lib/motion';
import { usePaint } from '@/lib/paint';
import { setOrigin } from '@/lib/result';
import type { SavedItem } from '@/lib/saved';

/** A saved apartment on its own paint; it grows into its result when tapped. */
export function ApartmentCard({ item }: { item: SavedItem }) {
  const router = useRouter();
  const { own } = usePaint(item.id);
  const box = useRef<ComponentRef<typeof View>>(null);
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const color = { color: own.on };

  function open() {
    box.current?.measureInWindow((x, y, width, height) => {
      setOrigin(item.id, { x, y, width, height });
      router.push({ pathname: '/apartment/[id]', params: { id: String(item.id) } });
    });
  }

  return (
    <Animated.View style={pressed}>
      <Pressable
        ref={box}
        role="link"
        onPress={open}
        onPressIn={() => scale.set(withSpring(0.97, PRESS))}
        onPressOut={() => scale.set(withSpring(1, PRESS))}
        className="flex-row items-center gap-4 rounded-xl p-4"
        style={{ backgroundColor: own.color }}>
        <View className="flex-1 gap-1">
          <Text className="text-lg font-sans-semibold leading-6" style={color}>
            {item.locationLabel}
          </Text>
          <Text className="text-sm" style={color}>
            {t('saved.rentLine', {
              asking: item.askingRentCents == null ? t('common.notGiven') : euros(item.askingRentCents),
              estimated: item.estimatedRentCents == null ? t('common.unavailable') : euros(item.estimatedRentCents),
            })}
          </Text>
          <Text className="text-sm" style={color}>
            {`${decimal(item.sizeM2)} m² · ${t('common.rooms')}: ${decimal(item.rooms)}`}
          </Text>
          {item.suitabilityScore != null && item.scoredComponents < item.totalComponents && (
            <Text className="text-sm" style={color}>
              {t('common.basedOn', { n: item.scoredComponents, total: item.totalComponents })}
            </Text>
          )}
          {item.outdated && (
            <Text className="text-sm font-sans-semibold" style={color}>
              {t('saved.outdated')}
            </Text>
          )}
        </View>
        {item.suitabilityScore == null ? (
          <Text className="text-sm" style={color}>
            {t('common.noScore')}
          </Text>
        ) : (
          <Text
            className="font-display text-4xl"
            style={color}
            maxFontSizeMultiplier={1.3}
            aria-label={t('saved.score', { value: decimal(item.suitabilityScore, 1) })}>
            {decimal(item.suitabilityScore, 1)}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}
