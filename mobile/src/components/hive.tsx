import { View } from 'react-native';

import { usePaints } from '@/lib/paint';

const LEVELS = [0.55, 0.85, 0.4, 1, 0.7];

/** The row of painted boards on empty screens. */
export function Hive({ height }: { height: number }) {
  const paints = usePaints();
  return (
    <View aria-hidden style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: height * 0.08 }}>
      {LEVELS.map((level, i) => (
        <View
          key={i}
          style={{
            width: height * 0.36,
            height: height * level,
            borderRadius: height * 0.09,
            backgroundColor: paints[i].color,
          }}
        />
      ))}
    </View>
  );
}
