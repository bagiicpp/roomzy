import { Tabs } from 'expo-router';
import { Bookmark, House, ScanSearch } from 'lucide-react-native';
import { Easing, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { t } from '@/lib/i18n';

type IconProps = { color: string; size: number };

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        lazy: false, // a tab built during its first slide would come in blank
        // Screens move the way the tab bar is laid out.
        ...(!reduced && {
          transitionSpec: { animation: 'timing', config: { duration: 220, easing: Easing.out(Easing.cubic) } },
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: {
              transform: [
                { translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-width, 0, width] }) },
              ],
            },
          }),
        }),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tab.home'),
          tabBarIcon: ({ color, size }) => <House {...({ color, size } as IconProps)} />,
        }}
      />
      <Tabs.Screen
        name="analyze"
        options={{
          title: t('tab.analyze'),
          tabBarIcon: ({ color, size }) => <ScanSearch {...({ color, size } as IconProps)} />,
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: t('tab.saved'),
          tabBarIcon: ({ color, size }) => <Bookmark {...({ color, size } as IconProps)} />,
        }}
      />
    </Tabs>
  );
}
