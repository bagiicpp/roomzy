import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { RentRange as Range } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

/** Space left and right of the likely range, as a share of the range. */
const MARGIN = 0.4;
const MARKER = 24;

/** Where the asking rent lies against the likely range. Far outside it, the marker stops at the edge. */
export function RentRange({ askingCents, range, color }: { askingCents: number; range: Range; color: string }) {
  const { euros } = useI18n();
  const width = Math.max(1, range.highCents - range.lowCents);
  const scale = 1 + 2 * MARGIN;
  const side = (MARGIN / scale) * 100;
  const asking = ((askingCents - range.lowCents) / width + MARGIN) / scale;
  const position = Math.min(1, Math.max(0, asking)) * 100;
  return (
    // The rents and the verdict say the same in words.
    <View aria-hidden>
      <View className="justify-center" style={{ height: MARKER, marginHorizontal: MARKER / 2 }}>
        <View className="h-2 rounded-full bg-accent">
          <View className="h-2 rounded-full bg-foreground" style={{ marginHorizontal: `${side}%` }} />
        </View>
        <View
          className="absolute rounded-sm border-[3px] border-foreground"
          style={{ left: `${position}%`, marginLeft: -MARKER / 2, width: MARKER, height: MARKER, backgroundColor: color }}
        />
      </View>
      <View className="flex-row justify-between gap-2" style={{ marginHorizontal: `${side - 5}%` }}>
        <Text variant="muted">{euros(range.lowCents)}</Text>
        <Text variant="muted">{euros(range.highCents)}</Text>
      </View>
    </View>
  );
}
