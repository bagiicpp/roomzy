import { Tabs } from 'expo-router';
import { Bookmark, House, ScanSearch } from 'lucide-react-native';

import { t } from '@/lib/i18n';

type IconProps = { color: string; size: number };

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }}>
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
