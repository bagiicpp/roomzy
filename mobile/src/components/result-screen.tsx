import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import type { Suitability } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { MOVE } from '@/lib/motion';
import type { Paint } from '@/lib/paint';
import type { Rect } from '@/lib/result';
import { partialBasis, scoreVerdict } from '@/lib/verdict';

const CORNER = 28;

/** The score on the apartment's paint, its Analysis below, and an optional bar at the bottom. */
export function ResultScreen({
  label,
  paint,
  suitability,
  origin = null,
  footer,
  children,
}: {
  label: string;
  paint: Paint;
  suitability: Suitability;
  /** The tapped card; the paint grows out of it. */
  origin?: Rect | null;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t, decimal } = useI18n();
  const barHeight = useHeaderHeight();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [paintHeight, setPaintHeight] = useState(0);
  const { score } = suitability;
  const partial = partialBasis(suitability);

  const grown = useSharedValue(origin ? 0 : 1);
  useEffect(() => {
    if (paintHeight > 0) grown.set(withSpring(1, MOVE));
  }, [grown, paintHeight]);

  const from = origin ?? { x: 0, y: 0, width, height: paintHeight };
  const paintStyle = useAnimatedStyle(() => {
    const p = grown.get();
    return {
      left: interpolate(p, [0, 1], [from.x, 0]),
      top: interpolate(p, [0, 1], [from.y, 0]),
      width: interpolate(p, [0, 1], [from.width, width]),
      height: interpolate(p, [0, 1], [from.height, paintHeight]),
      borderTopLeftRadius: interpolate(p, [0, 1], [20, 0]),
      borderTopRightRadius: interpolate(p, [0, 1], [20, 0]),
    };
  });
  const contentStyle = useAnimatedStyle(() => ({ opacity: interpolate(grown.get(), [0.3, 0.9], [0, 1], 'clamp') }));
  const barStyle = useAnimatedStyle(() => ({ opacity: grown.get() > 0.98 ? 1 : 0 }));

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerTintColor: paint.on,
          headerTitle: () => (
            <Text
              className="font-sans-semibold leading-5"
              style={{ color: paint.on }}
              numberOfLines={2}
              maxFontSizeMultiplier={1.1} // the header has a fixed height
              role="heading">
              {label}
            </Text>
          ),
        }}
      />
      <StatusBar style={paint.on === '#FFFFFF' ? 'light' : 'dark'} />
      <ScrollView className="flex-1" bounces={false} overScrollMode="never" contentContainerClassName="pb-8">
        <Animated.View
          style={[
            {
              position: 'absolute',
              backgroundColor: paint.color,
              borderBottomLeftRadius: CORNER,
              borderBottomRightRadius: CORNER,
            },
            paintStyle,
          ]}
        />
        <Animated.View style={contentStyle}>
          <View
            className="gap-2 px-5 pb-5"
            style={{ paddingTop: barHeight + 4 }}
            onLayout={(e) => setPaintHeight(e.nativeEvent.layout.height)}>
            {score == null ? (
              <Text className="py-6 font-display text-3xl" style={{ color: paint.on }}>
                {t('view.noScoreComputed')}
              </Text>
            ) : (
              <View className="flex-row flex-wrap items-end justify-between gap-x-4">
                <Text
                  className="font-display"
                  style={{ color: paint.on, fontSize: 128, lineHeight: 132, letterSpacing: -5, marginLeft: -4 }}
                  maxFontSizeMultiplier={1}
                  aria-label={`${t('common.suitabilityScore')}: ${t('common.outOf10', { value: decimal(score, 1) })}`}>
                  {decimal(score, 1)}
                </Text>
                <Text
                  className="pb-5 font-display text-2xl leading-7"
                  style={{ color: paint.on, flexGrow: 1, flexBasis: 120 }}>
                  {t(`view.fit.${scoreVerdict(score)}`)}
                </Text>
              </View>
            )}
            {score != null && partial && (
              <Text className="font-sans-semibold" style={{ color: paint.on }}>
                {t('common.basedOn', partial)}
              </Text>
            )}
          </View>
          <View className="gap-5 px-4 pt-5">{children}</View>
        </Animated.View>
      </ScrollView>
      {/* Keeps the back arrow and the address readable while the page scrolls under them. */}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, height: barHeight, backgroundColor: paint.color },
          barStyle,
        ]}
      />
      {footer && (
        <View className="border-t border-border bg-background px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          {footer}
        </View>
      )}
    </View>
  );
}
