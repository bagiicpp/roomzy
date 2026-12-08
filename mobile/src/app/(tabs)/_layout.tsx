import { Tabs } from 'expo-router';
import { Bookmark, House, ScanSearch } from 'lucide-react-native';

type IconProps = { color: string; size: number };

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <House {...({ color, size } as IconProps)} />,
        }}
      />
      <Tabs.Screen
        name="analyze"
        options={{
          title: 'Analyze',
          tabBarIcon: ({ color, size }) => <ScanSearch {...({ color, size } as IconProps)} />,
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved',
          tabBarIcon: ({ color, size }) => <Bookmark {...({ color, size } as IconProps)} />,
        }}
      />
    </Tabs>
  );
}
