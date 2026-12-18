import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** A tab without a header bar: content stays below the status bar. */
export function Screen({ children }: { children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: top }}>
      {children}
    </View>
  );
}

/** Related fields on one surface. */
export function Group({ children }: { children: React.ReactNode }) {
  return <View className="gap-5 rounded-xl bg-card p-4">{children}</View>;
}

/** The main action, always within reach. */
export function Footer({ children, inset = 0 }: { children: React.ReactNode; inset?: number }) {
  return (
    <View className="gap-3 border-t border-border bg-background px-4 pt-3" style={{ paddingBottom: inset + 12 }}>
      {children}
    </View>
  );
}
